import { Info, X } from 'lucide-react';

interface SetupBannerProps {
  onDismiss: () => void;
}

export function SetupBanner({ onDismiss }: SetupBannerProps) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-900">
      <div className="flex items-center gap-2.5 min-w-0">
        <Info className="w-4 h-4 text-amber-600 shrink-0" />
        <p className="leading-snug">
          <span className="font-semibold">데모 데이터 모드로 실행 중입니다.</span>{' '}
          실제 Supabase 연동을 위해{' '}
          <code className="font-mono text-[11.5px] bg-amber-100 px-1 py-0.5 rounded">
            VITE_SUPABASE_URL
          </code>{' '}
          및{' '}
          <code className="font-mono text-[11.5px] bg-amber-100 px-1 py-0.5 rounded">
            VITE_SUPABASE_ANON_KEY
          </code>{' '}
          환경 변수를 설정해 주세요.
        </p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="text-amber-700 hover:text-amber-900 p-1 rounded shrink-0"
        aria-label="안내 닫기"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
