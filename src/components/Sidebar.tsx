import {
  FileUp,
  ListChecks,
  BarChart3,
  LogOut,
  ReceiptText,
  X,
  LogIn,
} from 'lucide-react';
import type { AppScreen, Profile } from '../types/expense';
import { Avatar } from './Avatar';

interface SidebarProps {
  activeScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
  user: Profile;
  isSupabaseConfigured: boolean;
  isAuthenticated: boolean;
  onSignOut: () => void;
  onOpenAuth: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: AppScreen; label: string; icon: typeof FileUp }[] = [
  { id: 'upload', label: '영수증 등록', icon: FileUp },
  { id: 'list', label: '지출 내역 목록', icon: ListChecks },
  { id: 'analytics', label: '월별 통계 대시보드', icon: BarChart3 },
];

export function Sidebar({
  activeScreen,
  onNavigate,
  user,
  isSupabaseConfigured,
  isAuthenticated,
  onSignOut,
  onOpenAuth,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const deptName = user.departments?.name || '소속 미지정';
  const roleLabel = user.role === 'admin' ? 'Admin' : 'Employee';

  const content = (
    <aside className="flex flex-col h-full w-[240px] bg-white border-r border-[#E5E7EB] shrink-0">
      {/* Brand Header */}
      <div className="px-5 pt-6 pb-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#2563EB] flex items-center justify-center shrink-0">
              <ReceiptText className="w-[18px] h-[18px] text-white" strokeWidth={2.2} />
            </div>
            <span className="text-[18px] font-bold tracking-tight text-[#111827] whitespace-nowrap">
              Smart Expense
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1 text-[#6B7280] hover:text-[#111827] rounded"
            aria-label="메뉴 닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-3">
          <span className="inline-flex items-center text-[11.5px] font-semibold text-[#2563EB] bg-[#EFF6FF] px-2.5 py-1 rounded-full whitespace-nowrap">
            {deptName} · {roleLabel}
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-2 space-y-1" aria-label="주 메뉴">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeScreen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[14px] font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                  : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] shrink-0 ${
                  isActive ? 'text-[#2563EB]' : 'text-[#6B7280]'
                }`}
                strokeWidth={isActive ? 2.2 : 1.8}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Profile Card */}
      <div className="p-4 border-t border-[#E5E7EB]">
        <div className="flex items-center gap-3 mb-3 min-w-0">
          <Avatar name={user.name} src={user.avatar_url} size="md" />
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold text-[#111827] truncate">
              {user.name}
            </p>
            <p
              className="text-[12px] text-[#6B7280] truncate"
              title={user.email}
            >
              {user.email}
            </p>
          </div>
        </div>

        {isSupabaseConfigured && !isAuthenticated ? (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] text-[13px] font-medium hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
          >
            <LogIn className="w-4 h-4 shrink-0" />
            <span>로그인</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-[#E5E7EB] bg-white text-[#374151] text-[13px] font-medium hover:bg-[#F9FAFB] hover:text-[#111827] transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0 text-[#6B7280]" />
            <span>로그아웃</span>
          </button>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <div className="hidden lg:block fixed inset-y-0 left-0 z-30 w-[240px]">
        {content}
      </div>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#111827]/40 transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full animate-fade-in">
            {content}
          </div>
        </div>
      )}
    </>
  );
}
