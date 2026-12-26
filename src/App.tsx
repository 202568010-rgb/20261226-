import { useCallback, useEffect, useState } from 'react';
import { Menu, ReceiptText } from 'lucide-react';
import type {
  AppScreen,
  ApprovalLog,
  Category,
  Department,
  ExpenseWithRelations,
  Profile,
  ToastMessage,
} from './types/expense';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  MOCK_APPROVAL_LOGS,
  MOCK_CATEGORIES,
  MOCK_DEPARTMENTS,
  MOCK_EXPENSES,
  MOCK_PROFILES,
} from './lib/mockData';
import { Sidebar } from './components/Sidebar';
import { SetupBanner } from './components/SetupBanner';
import { AuthModal } from './components/AuthModal';
import { ToastContainer } from './components/ToastContainer';
import { ReceiptUploadScreen } from './components/ReceiptUploadScreen';
import { ExpenseListScreen } from './components/ExpenseListScreen';
import { ExpenseDetailDrawer } from './components/ExpenseDetailDrawer';
import { MonthlyAnalyticsScreen } from './components/MonthlyAnalyticsScreen';

export default function App() {
  const [activeScreen, setActiveScreen] = useState<AppScreen>('upload');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showSetupBanner, setShowSetupBanner] = useState(!isSupabaseConfigured);

  // Auth & user profile state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<Profile>(MOCK_PROFILES[0]);
  const [isDemoMode, setIsDemoMode] = useState(!isSupabaseConfigured);

  // Domain data state
  const [departments, setDepartments] = useState<Department[]>(MOCK_DEPARTMENTS);
  const [categories, setCategories] = useState<Category[]>(MOCK_CATEGORIES);
  const [expenses, setExpenses] = useState<ExpenseWithRelations[]>(MOCK_EXPENSES);
  const [approvalLogs, setApprovalLogs] = useState<ApprovalLog[]>(MOCK_APPROVAL_LOGS);
  const [isLoadingData, setIsLoadingData] = useState(false);

  // Drawer & cross-screen filter handoff
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(null);
  const [listDeptFilter, setListDeptFilter] = useState<string>('all');
  const [listFlaggedOnly, setListFlaggedOnly] = useState(false);

  // Notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadSupabaseData = useCallback(
    async (userId: string) => {
      if (!supabase) return;
      setIsLoadingData(true);
      try {
        const [profileRes, deptRes, catRes, expRes, logRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('id, email, name, department_id, role, avatar_url, departments(id, name, monthly_budget)')
            .eq('id', userId)
            .single(),
          supabase.from('departments').select('id, name, monthly_budget').order('name'),
          supabase.from('categories').select('id, name, description').order('name'),
          supabase
            .from('expenses')
            .select(
              '*, profile:profiles!expenses_user_id_fkey(id, name, email, avatar_url, department_id), department:departments(id, name, monthly_budget), category:categories(id, name, description)'
            )
            .order('expense_date', { ascending: false })
            .order('created_at', { ascending: false }),
          supabase
            .from('approval_logs')
            .select('*, actor:profiles!approval_logs_actor_id_fkey(id, name, email, role)')
            .order('acted_at', { ascending: false }),
        ]);

        if (profileRes.data) {
          const row = profileRes.data as unknown as Profile & {
            departments?: Department | Department[] | null;
          };
          const joinedDept = Array.isArray(row.departments)
            ? row.departments[0] || null
            : row.departments || null;
          setCurrentUser({
            id: row.id,
            email: row.email,
            name: row.name,
            department_id: row.department_id,
            role: row.role,
            avatar_url: row.avatar_url,
            departments: joinedDept,
          });
        }

        if (deptRes.data && deptRes.data.length > 0) {
          setDepartments(deptRes.data as Department[]);
        }
        if (catRes.data && catRes.data.length > 0) {
          setCategories(catRes.data as Category[]);
        }
        if (!expRes.error && expRes.data) {
          setExpenses(expRes.data as ExpenseWithRelations[]);
        }
        if (!logRes.error && logRes.data) {
          setApprovalLogs(logRes.data as ApprovalLog[]);
        }
        setIsDemoMode(false);
      } catch {
        notify('error', '데이터 로드 실패', 'Supabase 데이터를 불러오지 못했습니다.');
      } finally {
        setIsLoadingData(false);
      }
    },
    [notify]
  );

  // Check Supabase session on mount
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setIsDemoMode(true);
      setIsAuthenticated(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setIsAuthenticated(true);
        setAuthModalOpen(false);
        void loadSupabaseData(session.user.id);
      } else {
        setIsAuthenticated(false);
        setAuthModalOpen(true);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setIsAuthenticated(true);
        setAuthModalOpen(false);
        void loadSupabaseData(session.user.id);
      } else {
        setIsAuthenticated(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadSupabaseData]);

  async function handleSignOut() {
    if (supabase && isAuthenticated) {
      await supabase.auth.signOut();
      setIsAuthenticated(false);
      setAuthModalOpen(true);
      notify('info', '로그아웃되었습니다', '다시 로그인하여 작업을 계속하세요.');
      return;
    }
    notify('info', '데모 모드 안내', '실제 로그아웃은 Supabase 연동 후 이용할 수 있습니다.');
  }

  async function handleSaveExpense(payload: {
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
  }): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const dept = departments.find((d) => d.id === payload.department_id) || null;
    const cat = categories.find((c) => c.id === payload.category_id) || null;

    if (!isDemoMode && supabase && isAuthenticated) {
      const { data: inserted, error } = await supabase
        .from('expenses')
        .insert({
          user_id: currentUser.id,
          department_id: payload.department_id || null,
          category_id: payload.category_id || null,
          receipt_path: payload.receipt_path,
          receipt_file_size: payload.receipt_file_size,
          expense_date: payload.expense_date,
          merchant_name: payload.merchant_name,
          business_number: payload.business_number,
          total_amount: payload.total_amount,
          vat_amount: payload.vat_amount,
          memo: payload.memo,
          ai_confidence: payload.ai_confidence,
          is_flagged: payload.is_flagged,
          flag_reason: payload.flag_reason,
          status: payload.status,
          submitted_at: payload.status === 'pending' ? nowIso : null,
        })
        .select('*')
        .single();

      if (error || !inserted) {
        notify('error', '지출 내역 저장 실패', error?.message || '다시 시도해 주세요.');
        return false;
      }

      const logAction = payload.status === 'pending' ? 'submitted' : 'draft_created';
      await supabase.from('approval_logs').insert({
        expense_id: inserted.id,
        actor_id: currentUser.id,
        action: logAction,
        comment: payload.status === 'pending' ? '영수증 등록 및 승인 요청 제출' : '임시저장 생성',
      });

      await loadSupabaseData(currentUser.id);
    } else {
      const newId = `exp-${Date.now().toString().slice(-6)}`;
      const newExpense: ExpenseWithRelations = {
        id: newId,
        user_id: currentUser.id,
        department_id: payload.department_id || null,
        category_id: payload.category_id || null,
        receipt_path: payload.receipt_path,
        receipt_file_size: payload.receipt_file_size,
        expense_date: payload.expense_date,
        merchant_name: payload.merchant_name,
        business_number: payload.business_number,
        total_amount: payload.total_amount,
        vat_amount: payload.vat_amount,
        memo: payload.memo,
        ai_confidence: payload.ai_confidence,
        is_flagged: payload.is_flagged,
        flag_reason: payload.flag_reason,
        status: payload.status,
        rejection_reason: null,
        submitted_at: payload.status === 'pending' ? nowIso : null,
        created_at: nowIso,
        profile: currentUser,
        department: dept,
        category: cat,
        local_preview_url: payload.local_preview_url,
      };
      setExpenses((prev) => [newExpense, ...prev]);

      const newLog: ApprovalLog = {
        id: `log-${Date.now()}`,
        expense_id: newId,
        actor_id: currentUser.id,
        action: payload.status === 'pending' ? 'submitted' : 'draft_created',
        comment: payload.status === 'pending' ? '영수증 등록 및 승인 요청 제출' : '임시저장 생성',
        acted_at: nowIso,
        actor: currentUser,
      };
      setApprovalLogs((prev) => [newLog, ...prev]);
    }

    notify(
      'success',
      payload.status === 'pending' ? '제출 완료 (승인대기)' : '임시저장 완료 (draft)',
      `${payload.merchant_name} 내역이 저장되었습니다.`
    );
    return true;
  }

  async function handleApproveExpense(expense: ExpenseWithRelations, comment: string) {
    if (currentUser.role !== 'admin') return;
    const nowIso = new Date().toISOString();

    if (!isDemoMode && supabase && isAuthenticated) {
      const { error } = await supabase
        .from('expenses')
        .update({ status: 'approved', rejection_reason: null })
        .eq('id', expense.id);

      if (error) {
        notify('error', '승인 처리 실패', error.message);
        return;
      }

      await supabase.from('approval_logs').insert({
        expense_id: expense.id,
        actor_id: currentUser.id,
        action: 'approved',
        comment: comment || '관리자 승인 완료',
      });

      await loadSupabaseData(currentUser.id);
    } else {
      setExpenses((prev) =>
        prev.map((e) =>
          e.id === expense.id ? { ...e, status: 'approved', rejection_reason: null } : e
        )
      );
      setApprovalLogs((prev) => [
        {
          id: `log-${Date.now()}`,
          expense_id: expense.id,
          actor_id: currentUser.id,
          action: 'approved',
          comment: comment || '관리자 승인 완료',
          acted_at: nowIso,
          actor: currentUser,
        },
        ...prev,
      ]);
    }

    notify('success', '승인 완료', `${expense.merchant_name} 건이 승인 처리되었습니다.`);
    setSelectedExpenseId(null);
  }

  async function handleRejectExpense(expense: ExpenseWithRelations, reason: string) {
    if (currentUser.role !== 'admin') return;
    const nowIso = new Date().toISOString();

    if (!isDemoMode && supabase && isAuthenticated) {
      const { error } = await supabase
        .from('expenses')
        .update({ status: 'rejected', rejection_reason: reason })
        .eq('id', expense.id);

      if (error) {
        notify('error', '반려 처리 실패', error.message);
        return;
      }

      await supabase.from('approval_logs').insert({
        expense_id: expense.id,
        actor_id: currentUser.id,
        action: 'rejected',
        comment: reason,
      });

      await loadSupabaseData(currentUser.id);
    } else {
      setExpenses((prev) =>
        prev.map((e) =>
          e.id === expense.id ? { ...e, status: 'rejected', rejection_reason: reason } : e
        )
      );
      setApprovalLogs((prev) => [
        {
          id: `log-${Date.now()}`,
          expense_id: expense.id,
          actor_id: currentUser.id,
          action: 'rejected',
          comment: reason,
          acted_at: nowIso,
          actor: currentUser,
        },
        ...prev,
      ]);
    }

    notify('info', '반려 처리 완료', `${expense.merchant_name} 건이 반려되었습니다.`);
    setSelectedExpenseId(null);
  }

  async function handleBulkApprove(targetIds: string[]) {
    if (currentUser.role !== 'admin' || targetIds.length === 0) return;
    const nowIso = new Date().toISOString();

    if (!isDemoMode && supabase && isAuthenticated) {
      const { data, error } = await supabase.rpc('bulk_approve_expenses', {
        target_ids: targetIds,
      });

      if (error) {
        notify('error', '일괄 승인 실패', error.message);
        return;
      }

      const updatedCount = typeof data === 'number' ? data : targetIds.length;
      await loadSupabaseData(currentUser.id);
      notify('success', '일괄 승인 완료', `선택한 ${updatedCount}건이 승인 처리되었습니다.`);
      return;
    }

    const idSet = new Set(targetIds);
    setExpenses((prev) =>
      prev.map((e) =>
        idSet.has(e.id) ? { ...e, status: 'approved', rejection_reason: null } : e
      )
    );
    const newLogs: ApprovalLog[] = targetIds.map((id, idx) => ({
      id: `log-bulk-${Date.now()}-${idx}`,
      expense_id: id,
      actor_id: currentUser.id,
      action: 'approved',
      comment: '선택 항목 일괄 승인 처리',
      acted_at: nowIso,
      actor: currentUser,
    }));
    setApprovalLogs((prev) => [...newLogs, ...prev]);

    notify('success', '일괄 승인 완료', `선택한 ${targetIds.length}건이 승인 처리되었습니다.`);
  }

  const selectedExpense = selectedExpenseId
    ? expenses.find((e) => e.id === selectedExpenseId) || null
    : null;

  function handleNavigateFromAnalytics(opts?: { departmentId?: string; flaggedOnly?: boolean }) {
    setListDeptFilter(opts?.departmentId || 'all');
    setListFlaggedOnly(Boolean(opts?.flaggedOnly));
    setActiveScreen('list');
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#111827]">
      {/* Sidebar */}
      <Sidebar
        activeScreen={activeScreen}
        onNavigate={(screen) => {
          if (screen === 'list') {
            setListFlaggedOnly(false);
          }
          setActiveScreen(screen);
        }}
        user={currentUser}
        isSupabaseConfigured={isSupabaseConfigured}
        isAuthenticated={isAuthenticated}
        onSignOut={() => void handleSignOut()}
        onOpenAuth={() => setAuthModalOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-20 flex items-center justify-between px-4 h-14 bg-white border-b border-[#E5E7EB]">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-[#2563EB] flex items-center justify-center">
            <ReceiptText className="w-4 h-4 text-white" />
          </div>
          <span className="text-[16px] font-bold text-[#111827]">Smart Expense</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="p-2 rounded-lg text-[#4B5563] hover:bg-[#F3F4F6]"
          aria-label="메뉴 열기"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      {/* Main Content Area */}
      <main className="lg:pl-[240px] min-h-screen">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {showSetupBanner && !isSupabaseConfigured && (
            <SetupBanner onDismiss={() => setShowSetupBanner(false)} />
          )}

          {activeScreen === 'upload' && (
            <ReceiptUploadScreen
              user={currentUser}
              departments={departments}
              categories={categories}
              existingExpenses={expenses}
              onSaveExpense={handleSaveExpense}
              onNotify={notify}
            />
          )}

          {activeScreen === 'list' && (
            <ExpenseListScreen
              expenses={expenses}
              departments={departments}
              categories={categories}
              currentUser={currentUser}
              isLoading={isLoadingData}
              initialDepartmentFilter={listDeptFilter}
              initialFlaggedOnly={listFlaggedOnly}
              onSelectExpense={(exp) => setSelectedExpenseId(exp.id)}
              onBulkApprove={handleBulkApprove}
              onNotify={notify}
            />
          )}

          {activeScreen === 'analytics' && (
            <MonthlyAnalyticsScreen
              departments={departments}
              categories={categories}
              expenses={expenses}
              isDemoMode={isDemoMode}
              onViewExpenses={handleNavigateFromAnalytics}
              onNotify={notify}
            />
          )}
        </div>
      </main>

      {/* Slide-over Expense Detail Drawer */}
      <ExpenseDetailDrawer
        expense={selectedExpense}
        logs={approvalLogs}
        currentUser={currentUser}
        onClose={() => setSelectedExpenseId(null)}
        onApprove={handleApproveExpense}
        onReject={handleRejectExpense}
      />

      {/* Supabase Auth Modal */}
      <AuthModal
        open={authModalOpen}
        allowClose={!isSupabaseConfigured || isAuthenticated}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={() => {
          setIsAuthenticated(true);
          setAuthModalOpen(false);
          notify('success', '로그인 완료', 'Smart Expense에 오신 것을 환영합니다.');
        }}
        onSwitchToDemo={() => {
          setIsDemoMode(true);
          setAuthModalOpen(false);
        }}
      />

      {/* Toasts */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
