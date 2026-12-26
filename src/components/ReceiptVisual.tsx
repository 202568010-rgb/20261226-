import { useState } from 'react';
import { FileText } from 'lucide-react';
import { formatNumber, isSafeImageUrl } from '../lib/format';

interface ReceiptVisualProps {
  src?: string | null;
  mimeType?: string | null;
  merchantName: string;
  businessNumber?: string | null;
  expenseDate: string;
  totalAmount: number;
  vatAmount: number;
  mode?: 'thumbnail' | 'preview';
  zoom?: number;
  rotation?: number;
}

export function ReceiptVisual({
  src,
  mimeType,
  merchantName,
  businessNumber,
  expenseDate,
  totalAmount,
  vatAmount,
  mode = 'preview',
  zoom = 100,
  rotation = 0,
}: ReceiptVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const isPdf = mimeType === 'application/pdf' || Boolean(src && /\.pdf(\?|$)/i.test(src));
  const hasRealUrl = !imgFailed && isSafeImageUrl(src);

  const supplyAmount = Math.max(0, totalAmount - vatAmount);
  const safeMerchant = merchantName || '가맹점 영수증';
  const safeDate = expenseDate || '2026-12-22';

  if (mode === 'thumbnail') {
    if (hasRealUrl && !isPdf) {
      return (
        <div className="w-9 h-11 rounded border border-[#E5E7EB] overflow-hidden bg-slate-100 shrink-0 flex items-center justify-center">
          <img
            src={src!}
            alt={`${safeMerchant} 영수증`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        </div>
      );
    }

    if (isPdf) {
      return (
        <div className="w-9 h-11 rounded border border-[#E5E7EB] bg-rose-50 text-rose-600 flex flex-col items-center justify-center shrink-0">
          <FileText className="w-4 h-4" />
          <span className="text-[8px] font-semibold mt-0.5">PDF</span>
        </div>
      );
    }

    // Crisp miniature thermal receipt visual matching the reference table
    return (
      <div
        className="w-9 h-11 rounded border border-slate-200 bg-gradient-to-b from-slate-50 to-slate-100 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.8)] flex flex-col justify-between p-1 shrink-0"
        title={`${safeMerchant} 영수증`}
      >
        <div className="w-full h-1 bg-slate-400/70 rounded-[1px]" />
        <div className="space-y-[2px]">
          <div className="w-full h-[2px] bg-slate-300" />
          <div className="w-4/5 h-[2px] bg-slate-300" />
          <div className="w-full h-[2px] bg-slate-300" />
          <div className="w-3/5 h-[2px] bg-slate-300" />
        </div>
        <div className="border-t border-dashed border-slate-300 pt-[2px] flex justify-end">
          <div className="w-2/3 h-[2px] bg-slate-500/70" />
        </div>
      </div>
    );
  }

  // Full preview mode
  const transformStyle = {
    transform: `scale(${zoom / 100}) rotate(${rotation}deg)`,
    transformOrigin: 'center center',
    transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
  };

  if (hasRealUrl && isPdf) {
    return (
      <div className="w-full h-full min-h-[340px] flex items-center justify-center bg-[#F3F4F6] rounded-lg overflow-hidden">
        <iframe
          src={src!}
          title={`${safeMerchant} PDF 영수증`}
          className="w-full h-[380px] border-0 bg-white"
        />
      </div>
    );
  }

  if (hasRealUrl) {
    return (
      <div className="w-full h-full min-h-[340px] flex items-center justify-center bg-[#F3F4F6] rounded-lg overflow-auto p-4">
        <img
          src={src!}
          alt={`${safeMerchant} 영수증 미리보기`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          style={transformStyle}
          className="max-h-[420px] max-w-full rounded shadow-sm object-contain bg-white"
        />
      </div>
    );
  }

  // Styled thermal paper receipt desk preview (matches screenshot aesthetics without broken images)
  return (
    <div className="w-full h-full min-h-[360px] flex items-center justify-center bg-[#E8ECEF] rounded-lg overflow-hidden p-5">
      <div
        style={transformStyle}
        className="w-[248px] bg-[#FCFCFB] shadow-[0_8px_24px_rgba(17,24,39,0.12)] border border-[#E5E7EB] px-5 py-6 text-[#1F2937] font-mono select-none"
      >
        <div className="text-center pb-3 border-b border-dashed border-[#9CA3AF]">
          <p className="font-sans text-[15px] font-bold tracking-tight text-[#111827]">
            {safeMerchant}
          </p>
          <p className="text-[10px] text-[#6B7280] mt-1 tracking-wide">
            신용카드 매출전표 (고객용)
          </p>
          <p className="text-[10px] text-[#4B5563] mt-1.5 tabular-nums">
            사업자번호: {businessNumber || '220-88-91823'}
          </p>
          <p className="text-[10px] text-[#6B7280] tabular-nums">
            결제일시: {safeDate} 19:43:55
          </p>
        </div>

        <div className="py-3 border-b border-dashed border-[#9CA3AF] text-[10.5px] space-y-1.5">
          <div className="flex justify-between text-[#6B7280] font-sans text-[10px] pb-1 border-b border-[#E5E7EB]">
            <span>내역</span>
            <span className="tabular-nums">금액</span>
          </div>
          <div className="flex justify-between tabular-nums">
            <span className="font-sans truncate pr-2">법인 경비 결제</span>
            <span>{formatNumber(supplyAmount)}</span>
          </div>
          <div className="flex justify-between tabular-nums text-[#4B5563]">
            <span className="font-sans">공급가액</span>
            <span>{formatNumber(supplyAmount)}</span>
          </div>
          <div className="flex justify-between tabular-nums text-[#4B5563]">
            <span className="font-sans">부가세(10%)</span>
            <span>{formatNumber(vatAmount)}</span>
          </div>
        </div>

        <div className="py-3 border-b border-dashed border-[#9CA3AF]">
          <div className="flex justify-between items-baseline">
            <span className="font-sans text-[12px] font-bold text-[#111827]">합계 금액</span>
            <span className="text-[15px] font-bold text-[#111827] tabular-nums">
              ₩{formatNumber(totalAmount)}
            </span>
          </div>
        </div>

        <div className="pt-3 text-[10px] text-[#4B5563] space-y-1 tabular-nums">
          <div className="flex justify-between">
            <span className="font-sans">카드사</span>
            <span className="font-sans">신한법인카드</span>
          </div>
          <div className="flex justify-between">
            <span className="font-sans">카드번호</span>
            <span>5410-****-****-3054</span>
          </div>
          <div className="flex justify-between">
            <span className="font-sans">승인번호</span>
            <span>83749102</span>
          </div>
        </div>
      </div>
    </div>
  );
}
