import { useEffect, useMemo, useState } from 'react';
import {
  Wallet,
  ClipboardList,
  PieChart as PieChartIcon,
  Download,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  PieChart,
  Pie,
} from 'recharts';
import type {
  Category,
  Department,
  ExpenseWithRelations,
  MonthlyDashboardKpi,
} from '../types/expense';
import { supabase } from '../lib/supabase';
import {
  MOCK_CATEGORY_BREAKDOWN,
  MOCK_DEPT_SPENT,
  MOCK_MONTHLY_TREND,
  MOCK_TOP_MERCHANTS,
  computeMockDashboardKpi,
} from '../lib/mockData';
import {
  downloadCsvWithBom,
  formatKRW,
  formatManWon,
  formatMonthLabel,
  formatNumber,
} from '../lib/format';

interface MonthlyAnalyticsScreenProps {
  departments: Department[];
  categories: Category[];
  expenses: ExpenseWithRelations[];
  isDemoMode: boolean;
  onViewExpenses: (opts?: { departmentId?: string; flaggedOnly?: boolean }) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

const MONTH_OPTIONS = [
  { year: 2026, month: 12 },
  { year: 2026, month: 11 },
  { year: 2026, month: 10 },
  { year: 2026, month: 9 },
  { year: 2026, month: 8 },
  { year: 2026, month: 7 },
];

const DEPT_BAR_COLORS = ['#2563EB', '#0D9488', '#D97706', '#64748B'];
const CATEGORY_COLORS = ['#2563EB', '#0D9488', '#D97706', '#64748B', '#7C3AED'];

export function MonthlyAnalyticsScreen({
  departments,
  categories,
  expenses,
  isDemoMode,
  onViewExpenses,
  onNotify,
}: MonthlyAnalyticsScreenProps) {
  const [period, setPeriod] = useState<'month' | 'quarter' | 'year'>('month');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('all');
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>('2026-12');
  const [kpi, setKpi] = useState<MonthlyDashboardKpi>(() =>
    computeMockDashboardKpi(null, 'month')
  );
  const [isLoadingKpi, setIsLoadingKpi] = useState(false);

  const [targetYear, targetMonth] = useMemo(() => {
    const [y, m] = selectedPeriodKey.split('-').map(Number);
    return [y || 2026, m || 12];
  }, [selectedPeriodKey]);

  // Fetch KPI via Supabase RPC when connected, otherwise compute fallback KPI
  useEffect(() => {
    const deptParam = selectedDeptId === 'all' ? null : selectedDeptId;

    if (isDemoMode || !supabase) {
      setKpi(computeMockDashboardKpi(deptParam, period));
      return;
    }

    let cancelled = false;
    async function loadKpi() {
      if (!supabase) return;
      setIsLoadingKpi(true);
      try {
        const { data, error } = await supabase.rpc('get_monthly_dashboard_kpi', {
          target_year: targetYear,
          target_month: targetMonth,
          target_department_id: deptParam,
        });
        if (cancelled) return;
        if (error || !data) {
          onNotify('warning', '대시보드 RPC 조회 실패', '기본 집계 데이터로 표시합니다.');
          setKpi(computeMockDashboardKpi(deptParam, period));
          return;
        }
        const row = Array.isArray(data) ? data[0] : data;
        if (row) {
          setKpi({
            total_spent: Number(row.total_spent) || 0,
            prev_spent: Number(row.prev_spent) || 0,
            mom_rate: Number(row.mom_rate) || 0,
            pending_count: Number(row.pending_count) || 0,
            pending_amount: Number(row.pending_amount) || 0,
            flagged_count: Number(row.flagged_count) || 0,
            total_budget: Number(row.total_budget) || 0,
            budget_rate: Number(row.budget_rate) || 0,
          });
        }
      } finally {
        if (!cancelled) setIsLoadingKpi(false);
      }
    }

    void loadKpi();

    return () => {
      cancelled = true;
    };
  }, [isDemoMode, targetYear, targetMonth, selectedDeptId, period, onNotify]);

  // Trend chart data
  const trendData = useMemo(() => {
    if (isDemoMode) {
      const ratio =
        selectedDeptId === 'all'
          ? 1
          : (MOCK_DEPT_SPENT[selectedDeptId] || 10_000_000) / 42_850_000;
      return MOCK_MONTHLY_TREND.map((item) => ({
        month: item.month,
        isCurrent: item.monthNum === targetMonth,
        total: Math.round(item.total * ratio),
        prevTrend: Math.round(item.prevTrend * ratio),
      }));
    }

    // Aggregate from loaded expenses for connected mode
    return MONTH_OPTIONS.slice()
      .reverse()
      .map(({ year, month }) => {
        const prefix = `${year}-${String(month).padStart(2, '0')}`;
        const sum = expenses
          .filter(
            (e) =>
              e.expense_date.startsWith(prefix) &&
              e.status !== 'rejected' &&
              (selectedDeptId === 'all' || e.department_id === selectedDeptId)
          )
          .reduce((acc, e) => acc + e.total_amount, 0);
        return {
          month: `${month}월`,
          isCurrent: month === targetMonth,
          total: sum,
          prevTrend: Math.round(sum * 1.03),
        };
      });
  }, [isDemoMode, expenses, selectedDeptId, targetMonth]);

  // Category donut data
  const categoryData = useMemo(() => {
    if (isDemoMode) {
      const totalTarget = kpi.total_spent;
      return MOCK_CATEGORY_BREAKDOWN.map((item) => ({
        ...item,
        amount: Math.round((totalTarget * item.ratio) / 100),
      }));
    }

    const prefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
    const filtered = expenses.filter(
      (e) =>
        e.expense_date.startsWith(prefix) &&
        e.status !== 'rejected' &&
        (selectedDeptId === 'all' || e.department_id === selectedDeptId)
    );
    const total = filtered.reduce((sum, e) => sum + e.total_amount, 0);

    return categories.map((cat, idx) => {
      const amt = filtered
        .filter((e) => e.category_id === cat.id)
        .reduce((sum, e) => sum + e.total_amount, 0);
      return {
        id: cat.id,
        name: cat.name,
        amount: amt,
        ratio: total > 0 ? Math.round((amt / total) * 100) : 0,
        color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      };
    });
  }, [isDemoMode, kpi.total_spent, expenses, categories, targetYear, targetMonth, selectedDeptId]);

  const categoryTotal = useMemo(
    () => categoryData.reduce((sum, item) => sum + item.amount, 0),
    [categoryData]
  );

  // Department budget execution rows
  const deptExecution = useMemo(() => {
    return departments.map((dept, idx) => {
      const spent = isDemoMode
        ? Math.round((MOCK_DEPT_SPENT[dept.id] || 0) * (period === 'month' ? 1 : period === 'quarter' ? 2.86 : 10.6))
        : expenses
            .filter(
              (e) =>
                e.department_id === dept.id &&
                e.status !== 'rejected' &&
                e.expense_date.startsWith(`${targetYear}-${String(targetMonth).padStart(2, '0')}`)
            )
            .reduce((sum, e) => sum + e.total_amount, 0);
      const budget = Math.round(
        dept.monthly_budget * (period === 'month' ? 1 : period === 'quarter' ? 3 : 12)
      );
      const rate = budget > 0 ? (spent / budget) * 100 : 0;
      return {
        ...dept,
        spent,
        budget,
        rate,
        color: DEPT_BAR_COLORS[idx % DEPT_BAR_COLORS.length],
      };
    });
  }, [departments, isDemoMode, expenses, period, targetYear, targetMonth]);

  // Top 5 merchants
  const topMerchants = useMemo(() => {
    if (isDemoMode) {
      return MOCK_TOP_MERCHANTS;
    }
    const prefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
    const map = new Map<string, { name: string; count: number; amount: number; isFlagged: boolean }>();
    for (const exp of expenses) {
      if (!exp.expense_date.startsWith(prefix)) continue;
      if (selectedDeptId !== 'all' && exp.department_id !== selectedDeptId) continue;
      const existing = map.get(exp.merchant_name) || {
        name: exp.merchant_name,
        count: 0,
        amount: 0,
        isFlagged: false,
      };
      existing.count += 1;
      existing.amount += exp.total_amount;
      if (exp.is_flagged) existing.isFlagged = true;
      map.set(exp.merchant_name, existing);
    }
    return Array.from(map.values())
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [isDemoMode, expenses, targetYear, targetMonth, selectedDeptId]);

  function handleExportReport() {
    const headers = ['항목', '구분', '건수/비중', '금액(KRW)', '예산(KRW)'];
    const rows: (string | number)[][] = [
      ['핵심 KPI', '총 지출액', `전월 대비 ${kpi.mom_rate >= 0 ? '+' : ''}${kpi.mom_rate}%`, kpi.total_spent, kpi.total_budget],
      ['핵심 KPI', '승인 대기', `${kpi.pending_count}건`, kpi.pending_amount, 0],
      ['핵심 KPI', '이상 지출', `${kpi.flagged_count}건`, 0, 0],
      ...deptExecution.map((d) => ['부서별 집행', d.name, `${d.rate.toFixed(1)}%`, d.spent, d.budget]),
      ...categoryData.map((c) => ['계정과목 비중', c.name, `${c.ratio}%`, c.amount, 0]),
    ];

    downloadCsvWithBom(
      `SmartExpense_월별리포트_${targetYear}${String(targetMonth).padStart(2, '0')}.csv`,
      headers,
      rows
    );
    onNotify('success', '리포트 내보내기 완료', `${formatMonthLabel(targetYear, targetMonth)} 통계 리포트가 저장되었습니다.`);
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[24px] font-bold tracking-tight text-[#111827] whitespace-nowrap">
          월별 통계 대시보드
        </h1>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented Toggle: 월 / 분기 / 연도 */}
          <div className="inline-flex items-center p-0.5 rounded-lg border border-[#E5E7EB] bg-white">
            {(
              [
                { key: 'month', label: '월' },
                { key: 'quarter', label: '분기' },
                { key: 'year', label: '연도' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPeriod(opt.key)}
                className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                  period === opt.key
                    ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Department Dropdown */}
          <select
            value={selectedDeptId}
            onChange={(e) => setSelectedDeptId(e.target.value)}
            aria-label="부서 선택"
            className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px] font-medium text-[#374151] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">전체 부서</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          {/* Month Selector */}
          <select
            value={selectedPeriodKey}
            onChange={(e) => setSelectedPeriodKey(e.target.value)}
            aria-label="조회 월 선택"
            className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px] font-medium text-[#374151] tabular-nums focus:border-[#2563EB] focus:outline-none"
          >
            {MONTH_OPTIONS.map((opt) => {
              const key = `${opt.year}-${String(opt.month).padStart(2, '0')}`;
              return (
                <option key={key} value={key}>
                  {formatMonthLabel(opt.year, opt.month)}
                </option>
              );
            })}
          </select>

          {/* Export Button */}
          <button
            type="button"
            onClick={handleExportReport}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#E5E7EB] bg-white text-[13px] font-medium text-[#374151] hover:bg-[#F9FAFB] hover:text-[#111827] transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#6B7280]" />
            <span>리포트 내보내기</span>
          </button>
        </div>
      </div>

      {/* Row 1: 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Total Spent */}
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between min-h-[128px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#4B5563]">
              이번 달 총지출
            </span>
            <Wallet className="w-4 h-4 text-[#2563EB] shrink-0" />
          </div>
          <div className="mt-3">
            {isLoadingKpi ? (
              <div className="h-8 w-36 rounded bg-slate-200 animate-pulse" />
            ) : (
              <p className="text-[26px] font-bold tracking-tight text-[#111827] tabular-nums leading-tight">
                {formatKRW(kpi.total_spent)}
              </p>
            )}
            <p className="text-[12px] text-[#6B7280] mt-1.5 tabular-nums">
              전월 대비 {kpi.mom_rate >= 0 ? '+' : ''}
              {kpi.mom_rate.toFixed(1)}% (승인 + 대기)
            </p>
          </div>
        </div>

        {/* KPI 2: Pending Count */}
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between min-h-[128px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#4B5563]">
              승인 대기 건수
            </span>
            <ClipboardList className="w-4 h-4 text-[#D97706] shrink-0" />
          </div>
          <div className="mt-3">
            <p className="text-[26px] font-bold tracking-tight text-[#111827] tabular-nums leading-tight">
              {formatNumber(kpi.pending_count)}건
            </p>
            <p className="text-[12px] text-[#6B7280] mt-1.5 tabular-nums">
              대기 합계 {formatKRW(kpi.pending_amount)}
            </p>
          </div>
        </div>

        {/* KPI 3: Budget Rate */}
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between min-h-[128px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#4B5563]">
              예산 집행률
            </span>
            <PieChartIcon className="w-4 h-4 text-[#0D9488] shrink-0" />
          </div>
          <div className="mt-3">
            <p className="text-[26px] font-bold tracking-tight text-[#111827] tabular-nums leading-tight">
              {kpi.budget_rate.toFixed(1)}%
            </p>
            <div className="mt-2 h-1.5 w-full rounded-full bg-[#E5E7EB] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, kpi.budget_rate))}%` }}
              />
            </div>
            <p className="text-[12px] text-[#6B7280] mt-1.5 tabular-nums">
              {period === 'month' ? '월' : period === 'quarter' ? '분기' : '연'} 예산{' '}
              {formatKRW(kpi.total_budget)} 기준
            </p>
          </div>
        </div>

        {/* KPI 4: Flagged Count */}
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between min-h-[128px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#4B5563]">
              중복 · 이상 지출
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[11px] font-semibold whitespace-nowrap">
              확인 필요
            </span>
          </div>
          <div className="mt-3">
            <button
              type="button"
              onClick={() => onViewExpenses({ flaggedOnly: true })}
              className="text-left group"
            >
              <p className="text-[26px] font-bold tracking-tight text-[#DC2626] tabular-nums leading-tight group-hover:underline">
                {formatNumber(kpi.flagged_count)}건
              </p>
              <p className="text-[12px] text-[#6B7280] mt-1.5">
                중복 청구 및 한도 초과 감지
              </p>
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Recharts Side-by-Side */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Monthly Trend Composed Chart */}
        <div className="xl:col-span-7 bg-white border border-[#E5E7EB] rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <h2 className="text-[16px] font-bold text-[#111827]">
              월별 지출 추이 (최근 6개월)
            </h2>
            <div className="flex items-center gap-4 text-[12px] text-[#4B5563]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
                총 지출액
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3 h-[2px] bg-[#D97706] rounded" />
                전월 대비 추세
              </span>
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={trendData}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="#F3F4F6"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  axisLine={{ stroke: '#E5E7EB' }}
                  tickLine={false}
                  tick={{ fill: '#6B7280', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6B7280', fontSize: 12 }}
                  tickFormatter={(v: number) => `${Math.round(v / 10000).toLocaleString('ko-KR')}만`}
                  width={56}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatKRW(Number(value) || 0),
                    name === 'total' ? '총 지출액' : '전월 대비 추세',
                  ]}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 8px 24px rgba(17,24,39,0.08)',
                    fontSize: 12.5,
                  }}
                />
                <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={42}>
                  {trendData.map((entry, idx) => (
                    <Cell
                      key={`bar-${idx}`}
                      fill={entry.isCurrent ? '#2563EB' : '#93C5FD'}
                    />
                  ))}
                </Bar>
                <Line
                  type="linear"
                  dataKey="prevTrend"
                  stroke="#D97706"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: '#D97706', strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: '#B45309' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Category Breakdown Donut */}
        <div className="xl:col-span-5 bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col">
          <h2 className="text-[16px] font-bold text-[#111827] mb-4">
            계정과목별 지출 비중
          </h2>

          <div className="flex-1 flex flex-col sm:flex-row items-center justify-between gap-5 my-auto">
            <div className="relative w-[190px] h-[190px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={1}
                    strokeWidth={0}
                  >
                    {categoryData.map((entry) => (
                      <Cell key={entry.id} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown) => formatKRW(Number(value) || 0)}
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #E5E7EB',
                      boxShadow: '0 8px 24px rgba(17,24,39,0.08)',
                      fontSize: 12.5,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-[11.5px] text-[#6B7280]">총액</span>
                <span className="text-[16px] font-bold text-[#111827] tabular-nums mt-0.5">
                  {formatManWon(categoryTotal)}
                </span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-3 min-w-0">
              {categoryData.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-[13px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-medium text-[#374151] whitespace-nowrap">
                      {item.name}
                    </span>
                  </div>
                  <span className="text-[#111827] font-semibold tabular-nums whitespace-nowrap text-right">
                    <span className="text-[#6B7280] font-normal mr-1">{item.ratio}% ·</span>
                    {formatKRW(item.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Department Execution & Top 5 Merchants */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Department Budget Execution */}
        <div className="xl:col-span-6 bg-white border border-[#E5E7EB] rounded-lg p-5">
          <h2 className="text-[16px] font-bold text-[#111827] mb-5">
            부서별 예산 대비 집행 현황
          </h2>

          <div className="space-y-4">
            {deptExecution.map((dept) => (
              <div key={dept.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-[13.5px]">
                  <span className="font-semibold text-[#111827] whitespace-nowrap">
                    {dept.name}
                  </span>
                  <span className="text-[12.5px] text-[#4B5563] tabular-nums whitespace-nowrap">
                    {formatKRW(dept.spent)} / {formatKRW(dept.budget)}{' '}
                    <span className="font-semibold text-[#111827]">
                      ({dept.rate.toFixed(1)}%)
                    </span>
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#F3F4F6] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(0, dept.rate))}%`,
                      backgroundColor: dept.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Top 5 Merchants */}
        <div className="xl:col-span-6 bg-white border border-[#E5E7EB] rounded-lg p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-[16px] font-bold text-[#111827]">
              이상 지출 및 TOP 5 가맹점
            </h2>
            <button
              type="button"
              onClick={() =>
                onViewExpenses({
                  departmentId: selectedDeptId === 'all' ? 'all' : selectedDeptId,
                })
              }
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap"
            >
              <span>전체 내역 보기</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {topMerchants.length === 0 ? (
            <p className="text-[13px] text-[#9CA3AF] py-8 text-center">
              해당 기간의 가맹점 지출 내역이 없습니다.
            </p>
          ) : (
            <ul className="divide-y divide-[#F3F4F6]">
              {topMerchants.map((merchant, idx) => (
                <li
                  key={merchant.name}
                  className="py-3 flex items-center justify-between gap-3 text-[13.5px]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 text-[13px] font-semibold text-[#6B7280] tabular-nums shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-semibold text-[#111827] truncate">
                      {merchant.name}
                    </span>
                    {merchant.isFlagged && (
                      <span
                        className="inline-flex items-center text-amber-600 shrink-0"
                        title="이상 지출 감지 가맹점"
                      >
                        <AlertTriangle className="w-4 h-4" />
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-4 shrink-0 tabular-nums">
                    <span className="text-[12.5px] text-[#6B7280] w-10 text-right">
                      {merchant.count}건
                    </span>
                    <span className="font-bold text-[#111827] w-24 text-right">
                      {formatKRW(merchant.amount)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
