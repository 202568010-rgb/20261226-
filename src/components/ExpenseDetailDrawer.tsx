import { useEffect, useState } from 'react';
import { X, AlertTriangle, Loader2 } from 'lucide-react';
import type { ApprovalLog, ExpenseWithRelations, Profile } from '../types/expense';
import {
  APPROVAL_ACTION_LABEL,
  STATUS_META,
  formatDateTimeKR,
  formatKRW,
} from '../lib/format';
import { createReceiptSignedUrl } from '../lib/supabase';
import { ReceiptVisual } from './ReceiptVisual';

interface ExpenseDetailDrawerProps {
  expense: ExpenseWithRelations | null;
  logs: ApprovalLog[];
  currentUser: Profile;
  onClose: () => void;
  onApprove: (expense: ExpenseWithRelations, comment: string) => Promise<void>;
  onReject: (expense: ExpenseWithRelations, reason: string) => Promise<void>;
}

export function ExpenseDetailDrawer({
  expense,
  logs,
  currentUser,
  onClose,
  onApprove,
  onReject,
}: ExpenseDetailDrawerProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submitting, setSubmitting] = useState<'approve' | 'reject' | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const isAdmin = currentUser.role === 'admin';

  useEffect(() => {
    setRejectionReason(expense?.rejection_reason || '');
    setValidationError(null);
    setSignedUrl(null);

    if (!expense) return;
    if (expense.local_preview_url) {
      setSignedUrl(expense.local_preview_url);
      return;
    }

    let cancelled = false;
    void createReceiptSignedUrl(expense.receipt_path).then((url) => {
      if (!cancelled && url) {
        setSignedUrl(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [expense]);

  if (!expense) return null;

  const statusMeta = STATUS_META[expense.status];
  const sortedLogs = [...logs]
    .filter((l) => l.expense_id === expense.id)
    .sort((a, b) => new Date(b.acted_at).getTime() - new Date(a.acted_at).getTime());

  async function handleRejectClick() {
    if (!expense) return;
    const trimmed = rejectionReason.trim();
    if (!trimmed) {
      setValidationError('반려 시 반려 사유를 반드시 입력해 주세요.');
      return;
    }
    setValidationError(null);
    setSubmitting('reject');
    try {
      await onReject(expense, trimmed);
    } finally {
      setSubmitting(null);
    }
  }

  async function handleApproveClick() {
    if (!expense) return;
    setValidationError(null);
    setSubmitting('approve');
    try {
      await onApprove(expense, rejectionReason.trim());
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#111827]/25 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel */}
      <aside
        className="relative z-10 w-full max-w-[440px] h-full bg-white border-l border-[#E5E7EB] shadow-[-8px_0_32px_rgba(17,24,39,0.08)] flex flex-col animate-slide-in-right"
        aria-label="지출 상세 내역"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="text-[18px] font-bold text-[#111827] whitespace-nowrap">
              지출 상세 내역
            </h2>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border whitespace-nowrap ${statusMeta.badgeClass}`}
            >
              {statusMeta.label}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#111827] flex items-center justify-center transition-colors shrink-0"
            aria-label="상세 패널 닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Receipt Preview */}
          <div className="rounded-lg border border-[#E5E7EB] overflow-hidden bg-[#F3F4F6] min-h-[260px] flex items-center justify-center">
            <ReceiptVisual
              src={signedUrl}
              merchantName={expense.merchant_name}
              businessNumber={expense.business_number}
              expenseDate={expense.expense_date}
              totalAmount={expense.total_amount}
              vatAmount={expense.vat_amount}
              mode="preview"
              zoom={88}
            />
          </div>

          {/* Flagged alert */}
          {expense.is_flagged && expense.flag_reason && (
            <div className="rounded-lg border border-amber-300 bg-[#FFFBEB] px-3.5 py-3 flex items-start gap-2 text-[12.5px]">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-amber-900">이상 지출 감지</p>
                <p className="text-amber-800 mt-0.5 leading-snug">{expense.flag_reason}</p>
              </div>
            </div>
          )}

          {/* Key-Value Summary */}
          <dl className="divide-y divide-[#F3F4F6] text-[13.5px]">
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-[#6B7280] shrink-0">결제일</dt>
              <dd className="text-[#111827] font-medium tabular-nums">
                {expense.expense_date}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-[#6B7280] shrink-0">가맹점명</dt>
              <dd className="text-[#111827] font-medium text-right truncate">
                {expense.merchant_name}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-[#6B7280] shrink-0">사업자번호</dt>
              <dd className="text-[#111827] font-mono text-[13px] tabular-nums">
                {expense.business_number || '-'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-[#6B7280] shrink-0">총 금액</dt>
              <dd className="text-[#111827] font-bold text-[15px] tabular-nums">
                {formatKRW(expense.total_amount)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-[#6B7280] shrink-0">부가세</dt>
              <dd className="text-[#374151] font-medium tabular-nums">
                {formatKRW(expense.vat_amount)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-[#6B7280] shrink-0">계정과목 · 부서</dt>
              <dd className="text-[#111827] font-medium text-right">
                {expense.category?.name || '-'} · {expense.department?.name || '-'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-[#6B7280] shrink-0">제출자</dt>
              <dd className="text-[#111827] font-medium text-right">
                {expense.profile?.name || '-'}
              </dd>
            </div>
          </dl>

          {/* Memo */}
          <div>
            <p className="text-[12.5px] font-medium text-[#6B7280] mb-1.5">참석자 및 메모</p>
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3 text-[13px] text-[#374151] leading-relaxed">
              {expense.memo || '입력된 메모가 없습니다.'}
            </div>
          </div>

          {/* Rejection reason display if already rejected */}
          {expense.status === 'rejected' && expense.rejection_reason && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-[12.5px]">
              <p className="font-semibold text-rose-800">반려 사유</p>
              <p className="text-rose-700 mt-0.5 leading-snug">{expense.rejection_reason}</p>
            </div>
          )}

          {/* Approval Logs Timeline */}
          <div>
            <p className="text-[12.5px] font-semibold text-[#374151] mb-3">
              결재 이력 (approval_logs)
            </p>
            {sortedLogs.length === 0 ? (
              <p className="text-[12.5px] text-[#9CA3AF]">기록된 결재 이력이 없습니다.</p>
            ) : (
              <div className="relative pl-4 space-y-4 before:absolute before:left-[5px] before:top-1.5 before:bottom-1.5 before:w-[1.5px] before:bg-[#E5E7EB]">
                {sortedLogs.map((log) => (
                  <div key={log.id} className="relative">
                    <span
                      className={`absolute -left-4 top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                        log.action === 'approved'
                          ? 'bg-emerald-600'
                          : log.action === 'rejected'
                          ? 'bg-rose-600'
                          : log.action === 'submitted'
                          ? 'bg-amber-500'
                          : 'bg-slate-400'
                      }`}
                    />
                    <p className="text-[13px] font-semibold text-[#111827] leading-snug">
                      {APPROVAL_ACTION_LABEL[log.action]}
                    </p>
                    <p className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
                      {formatDateTimeKR(log.acted_at)} · {log.actor?.name || '시스템'}
                    </p>
                    {log.comment && (
                      <p className="text-[12px] text-[#4B5563] mt-1 leading-snug">
                        {log.comment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Admin Action Footer */}
        <div className="px-6 py-4 border-t border-[#E5E7EB] bg-white space-y-3 shrink-0">
          <div>
            <label
              htmlFor="rejection-reason"
              className="block text-[12.5px] font-semibold text-[#374151] mb-1.5"
            >
              반려 사유 (rejection_reason - 반려 시 필수)
            </label>
            <textarea
              id="rejection-reason"
              rows={2}
              value={rejectionReason}
              onChange={(e) => {
                setRejectionReason(e.target.value);
                if (validationError) setValidationError(null);
              }}
              disabled={!isAdmin || submitting !== null}
              placeholder={
                isAdmin
                  ? '반려 시 사유를 입력하세요...'
                  : '관리자(Admin) 권한 사용자만 결재할 수 있습니다.'
              }
              className="w-full rounded-lg border border-[#E5E7EB] bg-white disabled:bg-[#F9FAFB] px-3 py-2 text-[13px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#2563EB] focus:outline-none resize-none"
            />
            {validationError && (
              <p className="text-[12px] text-rose-600 mt-1">{validationError}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={!isAdmin || submitting !== null}
              onClick={() => void handleRejectClick()}
              className="py-2.5 px-4 rounded-lg border border-rose-500 bg-white text-rose-600 text-[13.5px] font-semibold hover:bg-rose-50 disabled:opacity-45 disabled:border-[#D1D5DB] disabled:text-[#9CA3AF] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {submitting === 'reject' && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>반려</span>
            </button>
            <button
              type="button"
              disabled={!isAdmin || submitting !== null}
              onClick={() => void handleApproveClick()}
              className="py-2.5 px-4 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-45 disabled:bg-[#9CA3AF] text-white text-[13.5px] font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {submitting === 'approve' && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>승인</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
