import { useMemo, useRef, useState, useEffect, type ChangeEvent, type DragEvent } from 'react';
import {
  CloudUpload,
  CheckCircle2,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Sparkles,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Camera,
} from 'lucide-react';
import { CameraCaptureModal } from './CameraCaptureModal';
import type {
  Category,
  Department,
  ExpenseWithRelations,
  Profile,
  ReceiptExtractionResult,
} from '../types/expense';
import {
  ALLOWED_RECEIPT_TYPES,
  MAX_RECEIPT_FILE_SIZE,
  RECEIPTS_BUCKET,
  buildReceiptStoragePath,
  supabase,
} from '../lib/supabase';
import {
  calculateAutoVat,
  fileToBase64,
  formatBusinessNumberInput,
  formatFileSize,
  formatKRW,
} from '../lib/format';
import { ReceiptVisual } from './ReceiptVisual';

interface ReceiptUploadScreenProps {
  user: Profile;
  departments: Department[];
  categories: Category[];
  existingExpenses: ExpenseWithRelations[];
  onSaveExpense: (payload: {
    receipt_path: string | null;
    receipt_file_size: number | null;
    expense_date: string;
    merchant_name: string;
    business_number: string | null;
    total_amount: number;
    vat_amount: number;
    category_id: string;
    department_id: string;
    memo: string | null;
    ai_confidence: number | null;
    is_flagged: boolean;
    flag_reason: string | null;
    status: 'draft' | 'pending';
    local_preview_url: string | null;
  }) => Promise<boolean>;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

export function ReceiptUploadScreen({
  user,
  departments,
  categories,
  existingExpenses,
  onSaveExpense,
  onNotify,
}: ReceiptUploadScreenProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  // Uploaded file state (initialized with screenshot-matching sample values)
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileMimeType, setFileMimeType] = useState<string>('image/jpeg');
  const [receiptPath, setReceiptPath] = useState<string>('receipts/2026/12/rcpt_8841.jpg');
  const [receiptFileSize, setReceiptFileSize] = useState<number>(1_468_006);
  const [uploadProgress, setUploadProgress] = useState<number>(100);
  const [isDragging, setIsDragging] = useState(false);

  // Viewer controls
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);

  // Form state mapped 1:1 to expenses table
  const [expenseDate, setExpenseDate] = useState<string>('2026-12-22');
  const [businessNumber, setBusinessNumber] = useState<string>('220-88-91823');
  const [merchantName, setMerchantName] = useState<string>('(주)우아한형제들 배민법인');
  const [totalAmount, setTotalAmount] = useState<number>(148_500);
  const [vatAmount, setVatAmount] = useState<number>(13_500);
  const [categoryId, setCategoryId] = useState<string>(categories[0]?.id || 'cat-meal');
  const [departmentId, setDepartmentId] = useState<string>(
    user.department_id || departments[3]?.id || departments[0]?.id || ''
  );
  const [memo, setMemo] = useState<string>(
    '경영지원팀 12월 결산 야근 식대 (김서연, 박민준, 이지훈 외 2명)'
  );
  const [aiConfidence, setAiConfidence] = useState<number | null>(96);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState<'draft' | 'pending' | null>(null);

  // Sync default category/department once loaded from Supabase
  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.id === categoryId)) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    if (user.department_id) {
      setDepartmentId(user.department_id);
    } else if (departments.length > 0 && !departments.some((d) => d.id === departmentId)) {
      setDepartmentId(departments[0].id);
    }
  }, [user.department_id, departments, departmentId]);

  // Revoke object URL on unmount / change
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Duplicate check: same expense_date + total_amount
  const duplicateMatch = useMemo(() => {
    if (!expenseDate || totalAmount <= 0) return null;
    return (
      existingExpenses.find(
        (exp) =>
          exp.expense_date === expenseDate &&
          Number(exp.total_amount) === Number(totalAmount) &&
          exp.status !== 'rejected'
      ) || null
    );
  }, [existingExpenses, expenseDate, totalAmount]);

  const isFlagged = Boolean(duplicateMatch);
  const flagReason = duplicateMatch
    ? `${duplicateMatch.expense_date} / ${formatKRW(duplicateMatch.total_amount)} 내역이 이미 1건 등록되어 있습니다. 제출 시 관리자 검토 대상으로 표시됩니다.`
    : null;

  async function analyzeFileWithGemini(file: File) {
    setIsAnalyzing(true);
    try {
      const base64Data = await fileToBase64(file);
      const response = await fetch('/api/receipts/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64Data,
          mimeType: file.type,
          categories: categories.map((c) => c.name),
        }),
      });

      const data = (await response.json()) as Partial<ReceiptExtractionResult> & { error?: string };

      if (!response.ok) {
        onNotify('error', 'AI 영수증 분석 실패', data.error || '잠시 후 다시 시도해 주세요.');
        return;
      }

      if (data.expense_date) setExpenseDate(data.expense_date);
      if (data.business_number !== undefined) {
        setBusinessNumber(formatBusinessNumberInput(data.business_number));
      }
      if (data.merchant_name) setMerchantName(data.merchant_name);
      if (typeof data.total_amount === 'number' && data.total_amount > 0) {
        setTotalAmount(data.total_amount);
        setVatAmount(
          typeof data.vat_amount === 'number'
            ? data.vat_amount
            : calculateAutoVat(data.total_amount)
        );
      }
      if (data.category_name) {
        const matched = categories.find(
          (c) => c.name === data.category_name || c.name.includes(data.category_name || '')
        );
        if (matched) setCategoryId(matched.id);
      }
      if (typeof data.confidence === 'number') {
        setAiConfidence(data.confidence);
      }

      onNotify(
        'success',
        'AI 자동 인식 완료',
        `영수증 정보가 입력 폼에 자동 반영되었습니다. (신뢰도 ${data.confidence ?? 0}%)`
      );
    } catch {
      onNotify('error', 'AI 분석 요청 오류', '서버와 통신할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function processSelectedFile(file: File) {
    if (!ALLOWED_RECEIPT_TYPES.includes(file.type as (typeof ALLOWED_RECEIPT_TYPES)[number])) {
      onNotify('error', '지원하지 않는 파일 형식', 'JPG, PNG, PDF 파일만 업로드할 수 있습니다.');
      return;
    }

    if (file.size > MAX_RECEIPT_FILE_SIZE) {
      onNotify('error', '파일 용량 초과', '최대 10MB 이하의 파일만 업로드할 수 있습니다.');
      return;
    }

    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }

    const nextPreview = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(nextPreview);
    setFileMimeType(file.type);
    setReceiptFileSize(file.size);
    setZoom(100);
    setRotation(0);

    const storageSubPath = buildReceiptStoragePath(file.name);
    const fullDisplayPath = `${RECEIPTS_BUCKET}/${storageSubPath}`;
    setReceiptPath(fullDisplayPath);
    setUploadProgress(25);

    if (supabase) {
      try {
        setUploadProgress(55);
        const { error } = await supabase.storage
          .from(RECEIPTS_BUCKET)
          .upload(storageSubPath, file, {
            contentType: file.type,
            upsert: false,
          });

        if (error) {
          setUploadProgress(100);
          onNotify(
            'warning',
            '스토리지 업로드 대기',
            `파일은 로컬에서 미리보기 중입니다. (${error.message})`
          );
        } else {
          setUploadProgress(100);
          onNotify('success', '영수증 업로드 완료', fullDisplayPath);
        }
      } catch {
        setUploadProgress(100);
        onNotify('warning', '스토리지 연결 확인 필요', '로컬 미리보기로 계속 진행할 수 있습니다.');
      }
    } else {
      // Smooth local preview progress
      setTimeout(() => setUploadProgress(72), 120);
      setTimeout(() => {
        setUploadProgress(100);
        onNotify('success', '파일 준비 완료', `${file.name} (${formatFileSize(file.size)})`);
      }, 280);
    }

    await analyzeFileWithGemini(file);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  }

  function handleTotalAmountChange(value: string) {
    const numeric = Number(value.replace(/\D/g, '')) || 0;
    setTotalAmount(numeric);
    setVatAmount(calculateAutoVat(numeric));
  }

  function handleVatChange(value: string) {
    const numeric = Number(value.replace(/\D/g, '')) || 0;
    setVatAmount(numeric);
  }

  async function handleReAnalyze() {
    if (!selectedFile) {
      onNotify(
        'info',
        '영수증 파일을 선택해 주세요',
        '좌측 업로드 영역에 JPG, PNG 또는 PDF 영수증 파일을 업로드하면 AI가 다시 분석합니다.'
      );
      fileInputRef.current?.click();
      return;
    }
    await analyzeFileWithGemini(selectedFile);
  }

  async function handleSave(status: 'draft' | 'pending') {
    if (!expenseDate) {
      onNotify('warning', '결제일 필수 입력', '결제일을 선택해 주세요.');
      return;
    }
    if (!merchantName.trim()) {
      onNotify('warning', '가맹점명 필수 입력', '가맹점명을 입력해 주세요.');
      return;
    }
    if (totalAmount <= 0) {
      onNotify('warning', '금액 확인 필요', '총 금액은 0원보다 커야 합니다.');
      return;
    }
    if (!categoryId) {
      onNotify('warning', '계정과목 필수 선택', '계정과목을 선택해 주세요.');
      return;
    }

    setIsSaving(status);
    try {
      const ok = await onSaveExpense({
        receipt_path: receiptPath || null,
        receipt_file_size: receiptFileSize || null,
        expense_date: expenseDate,
        merchant_name: merchantName.trim(),
        business_number: businessNumber.trim() || null,
        total_amount: totalAmount,
        vat_amount: vatAmount,
        category_id: categoryId,
        department_id: departmentId,
        memo: memo.trim() || null,
        ai_confidence: aiConfidence,
        is_flagged: isFlagged,
        flag_reason: isFlagged ? flagReason : null,
        status,
        local_preview_url: previewUrl,
      });

      if (ok && isFlagged && status === 'pending') {
        onNotify(
          'warning',
          '중복 검토 대상으로 제출되었습니다',
          '동일 결제일·금액 내역이 감지되어 관리자 확인 표시가 추가되었습니다.'
        );
      }
    } finally {
      setIsSaving(null);
    }
  }

  const userDefaultDeptName =
    departments.find((d) => d.id === user.department_id)?.name || user.departments?.name || '';

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-[24px] font-bold tracking-tight text-[#111827] whitespace-nowrap">
            영수증 등록
          </h1>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF2F6] text-[12px] font-medium text-[#4B5563] whitespace-nowrap">
            임시저장 · 신규 등록
          </span>
        </div>
        <p className="text-[12.5px] font-mono text-[#6B7280] whitespace-nowrap">
          expenses / receipts bucket
        </p>
      </div>

      {/* Main Split Grid: 45% Left / 55% Right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Column (45% ≈ 5/12) */}
        <div className="xl:col-span-5 space-y-4">
          {/* Upload Zone */}
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-3.5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-lg border border-dashed px-4 py-4 flex flex-col gap-3 transition-colors ${
                isDragging
                  ? 'border-[#2563EB] bg-[#EFF6FF]'
                  : 'border-[#CBD5E1] bg-[#FAFBFC] hover:border-[#94A3B8]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                  <CloudUpload className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#111827] leading-snug">
                    영수증 파일을 끌어다 놓거나 촬영하세요
                  </p>
                  <p className="text-[12px] text-[#6B7280] mt-0.5">
                    JPG, PNG, PDF 지원 (최대 10MB)
                  </p>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
              <input
                ref={nativeCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCameraModalOpen(true)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12.5px] font-semibold transition-colors whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>사진 촬영</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white text-[12.5px] font-semibold text-[#374151] hover:bg-[#F9FAFB] hover:text-[#111827] transition-colors whitespace-nowrap"
                >
                  파일 변경
                </button>
              </div>
            </div>

            {/* Upload Progress Card */}
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {uploadProgress < 100 ? '이미지 업로드 중' : '이미지 업로드 완료'}
                </span>
                <span className="text-[12px] font-semibold text-[#374151] tabular-nums">
                  {uploadProgress}%
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#16A34A] transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[12px] font-mono text-[#6B7280] tabular-nums">
                <span className="truncate">{receiptPath}</span>
                <span className="shrink-0">({formatFileSize(receiptFileSize)})</span>
              </div>
            </div>

            {/* Receipt Preview Card */}
            <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#111827] whitespace-nowrap">
                  영수증 미리보기
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(60, z - 20))}
                    className="w-8 h-8 rounded-lg border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827] flex items-center justify-center transition-colors"
                    aria-label="축소"
                    title="축소"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-[12px] font-medium text-[#4B5563] w-11 text-center tabular-nums">
                    {zoom}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(200, z + 20))}
                    className="w-8 h-8 rounded-lg border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827] flex items-center justify-center transition-colors"
                    aria-label="확대"
                    title="확대"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    className="w-8 h-8 rounded-lg border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827] flex items-center justify-center transition-colors"
                    aria-label="90도 회전"
                    title="90도 회전"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-3 bg-[#F9FAFB] min-h-[380px] flex items-center justify-center">
                <ReceiptVisual
                  src={previewUrl}
                  mimeType={fileMimeType}
                  merchantName={merchantName}
                  businessNumber={businessNumber}
                  expenseDate={expenseDate}
                  totalAmount={totalAmount}
                  vatAmount={vatAmount}
                  mode="preview"
                  zoom={zoom}
                  rotation={rotation}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (55% ≈ 7/12) */}
        <div className="xl:col-span-7">
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-6">
            {/* Form Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <h2 className="text-[18px] font-bold text-[#111827]">지출 정보 입력</h2>
              {isAnalyzing ? (
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#2563EB] bg-[#EFF6FF] px-3 py-1 rounded-full whitespace-nowrap">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  AI 영수증 분석 중...
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#2563EB] bg-[#EFF6FF] px-3 py-1 rounded-full whitespace-nowrap tabular-nums">
                  <Sparkles className="w-3.5 h-3.5" />
                  AI 자동 인식 완료 · 신뢰도 {aiConfidence ?? 96}%
                </span>
              )}
            </div>

            {/* Duplicate / Flagged Warning Banner */}
            {isFlagged && flagReason && (
              <div className="mb-5 rounded-lg border border-amber-300 bg-[#FFFBEB] px-4 py-3.5 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-[13px] leading-relaxed">
                  <p className="font-semibold text-amber-900">
                    중복 청구 의심: 동일 결제일 · 금액 내역이 존재합니다
                  </p>
                  <p className="text-amber-800 mt-0.5 tabular-nums">{flagReason}</p>
                </div>
              </div>
            )}

            {/* Expense Form */}
            <div className="space-y-4">
              {/* Row 1: Date & Business Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="expense-date"
                    className="block text-[13px] font-semibold text-[#374151] mb-1.5"
                  >
                    결제일 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="expense-date"
                    type="date"
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full h-11 rounded-lg border border-[#E5E7EB] bg-white px-3.5 text-[14px] text-[#111827] tabular-nums focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="business-number"
                    className="block text-[13px] font-semibold text-[#374151] mb-1.5"
                  >
                    사업자번호
                  </label>
                  <input
                    id="business-number"
                    type="text"
                    value={businessNumber}
                    onChange={(e) => setBusinessNumber(formatBusinessNumberInput(e.target.value))}
                    placeholder="000-00-00000"
                    className="w-full h-11 rounded-lg border border-[#E5E7EB] bg-white px-3.5 text-[14px] text-[#111827] font-mono tabular-nums placeholder-[#9CA3AF] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              {/* Row 2: Merchant Name */}
              <div>
                <label
                  htmlFor="merchant-name"
                  className="block text-[13px] font-semibold text-[#374151] mb-1.5"
                >
                  가맹점명 <span className="text-rose-500">*</span>
                </label>
                <input
                  id="merchant-name"
                  type="text"
                  value={merchantName}
                  onChange={(e) => setMerchantName(e.target.value)}
                  placeholder="예: (주)우아한형제들 배민법인"
                  className="w-full h-11 rounded-lg border border-[#E5E7EB] bg-white px-3.5 text-[14px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              {/* Row 3: Total Amount & VAT */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="total-amount"
                    className="block text-[13px] font-semibold text-[#374151] mb-1.5"
                  >
                    총 금액 (KRW) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="total-amount"
                      type="text"
                      inputMode="numeric"
                      value={totalAmount > 0 ? totalAmount.toLocaleString('ko-KR') : ''}
                      onChange={(e) => handleTotalAmountChange(e.target.value)}
                      placeholder="0"
                      className="w-full h-11 rounded-lg border border-[#E5E7EB] bg-white pl-3.5 pr-9 text-right text-[14.5px] font-semibold text-[#111827] tabular-nums focus:border-[#2563EB] focus:outline-none"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] text-[#6B7280] pointer-events-none">
                      원
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="vat-amount"
                    className="block text-[13px] font-semibold text-[#374151] mb-1.5"
                  >
                    부가세 (자동 계산 · 수정 가능)
                  </label>
                  <div className="relative">
                    <input
                      id="vat-amount"
                      type="text"
                      inputMode="numeric"
                      value={vatAmount >= 0 ? vatAmount.toLocaleString('ko-KR') : ''}
                      onChange={(e) => handleVatChange(e.target.value)}
                      placeholder="0"
                      className="w-full h-11 rounded-lg border border-[#E5E7EB] bg-white pl-3.5 pr-9 text-right text-[14.5px] font-medium text-[#374151] tabular-nums focus:border-[#2563EB] focus:outline-none"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] text-[#6B7280] pointer-events-none">
                      원
                    </span>
                  </div>
                </div>
              </div>

              {/* Row 4: Category & Department */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="category-id"
                    className="block text-[13px] font-semibold text-[#374151] mb-1.5"
                  >
                    계정과목 <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="category-id"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full h-11 rounded-lg border border-[#E5E7EB] bg-white px-3.5 text-[14px] text-[#111827] focus:border-[#2563EB] focus:outline-none"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="department-id"
                    className="block text-[13px] font-semibold text-[#374151] mb-1.5"
                  >
                    귀속 부서
                  </label>
                  <select
                    id="department-id"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full h-11 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-[14px] text-[#374151] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  >
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name}
                        {dept.name === userDefaultDeptName ? ' (프로필 기본값)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 5: Memo */}
              <div>
                <label
                  htmlFor="expense-memo"
                  className="block text-[13px] font-semibold text-[#374151] mb-1.5"
                >
                  참석자 및 메모
                </label>
                <textarea
                  id="expense-memo"
                  rows={4}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="참석자 명단 및 지출 목적을 입력하세요."
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-3 text-[14px] text-[#111827] placeholder-[#9CA3AF] leading-relaxed focus:border-[#2563EB] focus:outline-none resize-none"
                />
              </div>

              {/* Action Bar */}
              <div className="pt-4 mt-2 border-t border-[#F3F4F6] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void handleReAnalyze()}
                  disabled={isAnalyzing}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E5E7EB] bg-white text-[13.5px] font-medium text-[#374151] hover:bg-[#F9FAFB] hover:text-[#111827] disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {isAnalyzing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span>AI 다시 분석</span>
                </button>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isSaving !== null}
                    onClick={() => void handleSave('draft')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#E5E7EB] bg-white text-[13.5px] font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {isSaving === 'draft' && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>임시 저장 (draft)</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving !== null}
                    onClick={() => void handleSave('pending')}
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-blue-400 text-white text-[13.5px] font-semibold transition-colors whitespace-nowrap"
                  >
                    {isSaving === 'pending' && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>제출하기 (pending)</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <CameraCaptureModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCapture={(file) => {
          void processSelectedFile(file);
        }}
        onFallbackFilePick={() => nativeCameraInputRef.current?.click()}
      />
    </div>
  );
}
