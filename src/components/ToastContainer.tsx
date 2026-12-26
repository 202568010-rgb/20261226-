import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types/expense';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const TOAST_STYLES = {
  success: {
    container: 'bg-white border-emerald-200 text-[#111827]',
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />,
  },
  error: {
    container: 'bg-white border-rose-200 text-[#111827]',
    icon: <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />,
  },
  warning: {
    container: 'bg-white border-amber-200 text-[#111827]',
    icon: <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />,
  },
  info: {
    container: 'bg-white border-blue-200 text-[#111827]',
    icon: <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />,
  },
};

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 w-[340px] max-w-[calc(100vw-2rem)]"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const style = TOAST_STYLES[toast.type];
        return (
          <div
            key={toast.id}
            className={`animate-fade-in flex items-start gap-2.5 rounded-lg border px-3.5 py-3 shadow-[0_8px_24px_rgba(17,24,39,0.08)] ${style.container}`}
          >
            {style.icon}
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold leading-snug">{toast.title}</p>
              {toast.description && (
                <p className="text-[12px] text-[#6B7280] mt-0.5 leading-snug">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="text-[#9CA3AF] hover:text-[#4B5563] p-0.5 rounded transition-colors shrink-0"
              aria-label="알림 닫기"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
