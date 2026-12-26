export type UserRole = 'employee' | 'admin';

export type ExpenseStatus = 'draft' | 'pending' | 'approved' | 'rejected';

export type ApprovalAction = 'draft_created' | 'submitted' | 'approved' | 'rejected';

export type AppScreen = 'upload' | 'list' | 'analytics';

export interface Department {
  id: string;
  name: string;
  monthly_budget: number;
}

export interface Category {
  id: string;
  name: string;
  description: string | null;
}

export interface Profile {
  id: string;
  email: string;
  name: string;
  department_id: string | null;
  role: UserRole;
  avatar_url: string | null;
  departments?: Department | null;
}

export interface Expense {
  id: string;
  user_id: string;
  department_id: string | null;
  category_id: string | null;
  receipt_path: string | null;
  receipt_file_size: number | null;
  expense_date: string;
  merchant_name: string;
  business_number: string | null;
  total_amount: number;
  vat_amount: number;
  memo: string | null;
  ai_confidence: number | null;
  is_flagged: boolean;
  flag_reason: string | null;
  status: ExpenseStatus;
  rejection_reason: string | null;
  submitted_at: string | null;
  created_at: string;
}

export interface ExpenseWithRelations extends Expense {
  profile?: Pick<Profile, 'id' | 'name' | 'email' | 'avatar_url' | 'department_id'> | null;
  department?: Pick<Department, 'id' | 'name' | 'monthly_budget'> | null;
  category?: Pick<Category, 'id' | 'name' | 'description'> | null;
  // Optional client-only preview URL for demo/local receipts not yet stored in Supabase Storage
  local_preview_url?: string | null;
}

export interface ApprovalLog {
  id: string;
  expense_id: string;
  actor_id: string;
  action: ApprovalAction;
  comment: string | null;
  acted_at: string;
  actor?: Pick<Profile, 'id' | 'name' | 'email' | 'role'> | null;
}

export interface MonthlyDashboardKpi {
  total_spent: number;
  prev_spent: number;
  mom_rate: number;
  pending_count: number;
  pending_amount: number;
  flagged_count: number;
  total_budget: number;
  budget_rate: number;
}

export interface ReceiptExtractionResult {
  expense_date: string;
  business_number: string;
  merchant_name: string;
  total_amount: number;
  vat_amount: number;
  category_name: string;
  confidence: number;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}
