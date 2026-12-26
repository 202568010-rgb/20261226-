import { useState, type FormEvent } from 'react';
import { ReceiptText, X, Loader2 } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface AuthModalProps {
  open: boolean;
  onClose?: () => void;
  allowClose?: boolean;
  onAuthenticated: () => void;
  onSwitchToDemo?: () => void;
}

export function AuthModal({
  open,
  onClose,
  allowClose = false,
  onAuthenticated,
  onSwitchToDemo,
}: AuthModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured || !supabase) {
      if (onSwitchToDemo) onSwitchToDemo();
      return;
    }

    if (!email.trim() || !password) {
      setError('이메일과 비밀번호를 입력해 주세요.');
      return;
    }

    setLoading(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError('이메일 또는 비밀번호가 올바르지 않습니다.');
        return;
      }

      onAuthenticated();
      if (onClose) onClose();
    } catch {
      setError('로그인 중 네트워크 오류가 발생했습니다. 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4">
      <div className="w-full max-w-[400px] bg-white border border-[#E5E7EB] rounded-lg p-6 shadow-[0_20px_48px_rgba(17,24,39,0.14)] animate-fade-in">
        <div className="flex items-start justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB] flex items-center justify-center shrink-0">
              <ReceiptText className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-[18px] font-bold text-[#111827] leading-tight">
                Smart Expense
              </h2>
              <p className="text-[12.5px] text-[#6B7280] mt-0.5">
                기업 계정으로 로그인하세요
              </p>
            </div>
          </div>
          {allowClose && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-[#6B7280] hover:text-[#111827] rounded transition-colors"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="auth-email"
              className="block text-[13px] font-medium text-[#374151] mb-1.5"
            >
              이메일
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.co.kr"
              className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-[14px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-[13px] font-medium text-[#374151] mb-1.5"
            >
              비밀번호
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="비밀번호를 입력하세요"
              className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-[14px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-[12.5px] text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-blue-400 text-white text-[14px] font-semibold transition-colors"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loading ? '로그인 중...' : '로그인'}</span>
          </button>
        </form>

        {!isSupabaseConfigured && (
          <div className="mt-4 pt-4 border-t border-[#E5E7EB] text-center">
            <p className="text-[12px] text-[#6B7280] mb-2.5">
              Supabase 환경 변수가 아직 설정되지 않았습니다.
            </p>
            {onSwitchToDemo && (
              <button
                type="button"
                onClick={onSwitchToDemo}
                className="w-full py-2 px-3 rounded-lg border border-[#E5E7EB] text-[13px] font-medium text-[#374151] hover:bg-[#F9FAFB] transition-colors"
              >
                샘플 데이터로 미리보기
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
