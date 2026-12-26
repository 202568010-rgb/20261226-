import { useMemo, useState, useEffect } from 'react';
import {
  Download,
  Check,
  Search,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Inbox,
} from 'lucide-react';
import type {
  Category,
  Department,
  ExpenseStatus,
  ExpenseWithRelations,
  Profile,
} from '../types/expense';
import {
  STATUS_META,
  downloadCsvWithBom,
  formatKRW,
  formatNumber,
} from '../lib/format';
import { ReceiptVisual } from './ReceiptVisual';

interface ExpenseListScreenProps {
  expenses: ExpenseWithRelations[];
  departments: Department[];
  categories: Category[];
  currentUser: Profile;
  isLoading: boolean;
  initialDepartmentFilter?: string;
  initialFlaggedOnly?: boolean;
  onSelectExpense: (expense: ExpenseWithRelations) => void;
  onBulkApprove: (ids: string[]) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

const PAGE_SIZE = 5;

const STATUS_TABS: { key: 'all' | ExpenseStatus; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'draft', label: '임시저장' },
  { key: 'pending', label: '승인대기' },
  { key: 'approved', label: '승인' },
  { key: 'rejected', label: '반려' },
];

export function ExpenseListScreen({
  expenses,
  departments,
  categories,
  currentUser,
  isLoading,
  initialDepartmentFilter = 'all',
  initialFlaggedOnly = false,
  onSelectExpense,
  onBulkApprove,
  onNotify,
}: ExpenseListScreenProps) {
  const [dateStart, setDateStart] = useState('2026-12-01');
  const [dateEnd, setDateEnd] = useState('2026-12-31');
  const [deptFilter, setDeptFilter] = useState<string>(initialDepartmentFilter);
  const [catFilter, setCatFilter] = useState<string>('all');
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ExpenseStatus>('all');
  const [flaggedOnly, setFlaggedOnly] = useState(initialFlaggedOnly);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [isBulkApproving, setIsBulkApproving] = useState(false);

  const isAdmin = currentUser.role === 'admin';

  useEffect(() => {
    setDeptFilter(initialDepartmentFilter);
    setFlaggedOnly(initialFlaggedOnly);
    setCurrentPage(1);
  }, [initialDepartmentFilter, initialFlaggedOnly]);

  // Base filtered set (before status chip) so status tab counts reflect current filters accurately
  const baseFiltered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (dateStart && exp.expense_date < dateStart) return false;
      if (dateEnd && exp.expense_date > dateEnd) return false;
      if (deptFilter !== 'all' && exp.department_id !== deptFilter) return false;
      if (catFilter !== 'all' && exp.category_id !== catFilter) return false;
      if (flaggedOnly && !exp.is_flagged) return false;
      if (q) {
        const merchant = (exp.merchant_name || '').toLowerCase();
        const submitter = (exp.profile?.name || '').toLowerCase();
        const memoText = (exp.memo || '').toLowerCase();
        if (!merchant.includes(q) && !submitter.includes(q) && !memoText.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [expenses, dateStart, dateEnd, deptFilter, catFilter, flaggedOnly, keyword]);

  const statusCounts = useMemo(() => {
    const counts = {
      all: baseFiltered.length,
      draft: 0,
      pending: 0,
      approved: 0,
      rejected: 0,
    };
    for (const exp of baseFiltered) {
      counts[exp.status] += 1;
    }
    return counts;
  }, [baseFiltered]);

  const filteredExpenses = useMemo(() => {
    if (statusFilter === 'all') return baseFiltered;
    return baseFiltered.filter((exp) => exp.status === statusFilter);
  }, [baseFiltered, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredExpenses.slice(start, start + PAGE_SIZE);
  }, [filteredExpenses, safePage]);

  const rangeStart = filteredExpenses.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(safePage * PAGE_SIZE, filteredExpenses.length);

  const allPageSelected =
    pageRows.length > 0 && pageRows.every((row) => selectedIds.has(row.id));

  function toggleSelectAllPage() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        pageRows.forEach((r) => next.delete(r.id));
      } else {
        pageRows.forEach((r) => next.add(r.id));
      }
      return next;
    });
  }

  function toggleRow(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleExportCsv() {
    if (filteredExpenses.length === 0) {
      onNotify('warning', '내보낼 데이터가 없습니다', '필터 조건을 확인해 주세요.');
      return;
    }

    const headers = [
      '결제일',
      '제출자',
      '부서',
      '가맹점명',
      '사업자번호',
      '계정과목',
      '총 금액(KRW)',
      '부가세(KRW)',
      '이상여부',
      '상태',
      '메모',
    ];

    const rows = filteredExpenses.map((e) => [
      e.expense_date,
      e.profile?.name || '',
      e.department?.name || '',
      e.merchant_name,
      e.business_number || '',
      e.category?.name || '',
      e.total_amount,
      e.vat_amount,
      e.is_flagged ? '이상' : '정상',
      STATUS_META[e.status].label,
      e.memo || '',
    ]);

    downloadCsvWithBom(`SmartExpense_지출내역_${dateStart}_${dateEnd}.csv`, headers, rows);
    onNotify(
      'success',
      'CSV 다운로드 완료',
      `필터된 ${filteredExpenses.length}건이 UTF-8(Excel 호환) CSV로 저장되었습니다.`
    );
  }

  async function handleBulkApproveClick() {
    if (!isAdmin) return;
    const targetIds = Array.from(selectedIds);
    if (targetIds.length === 0) {
      onNotify('warning', '항목을 선택해 주세요', '일괄 승인할 지출 내역 체크박스를 선택하세요.');
      return;
    }
    setIsBulkApproving(true);
    try {
      await onBulkApprove(targetIds);
      setSelectedIds(new Set());
    } finally {
      setIsBulkApproving(false);
    }
  }

  function resetFilters() {
    setDateStart('2026-12-01');
    setDateEnd('2026-12-31');
    setDeptFilter('all');
    setCatFilter('all');
    setKeyword('');
    setStatusFilter('all');
    setFlaggedOnly(false);
    setCurrentPage(1);
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[24px] font-bold tracking-tight text-[#111827] whitespace-nowrap">
          지출 내역 목록
        </h1>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E5E7EB] bg-white text-[13.5px] font-medium text-[#374151] hover:bg-[#F9FAFB] hover:text-[#111827] transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#6B7280]" />
            <span>엑셀 다운로드 (CSV/XLSX)</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => void handleBulkApproveClick()}
              disabled={isBulkApproving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-blue-400 text-white text-[13.5px] font-semibold transition-colors whitespace-nowrap"
            >
              {isBulkApproving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>
                선택 항목 일괄 승인
                {selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar Card */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-3.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          {/* Date range */}
          <div className="md:col-span-5">
            <label className="block text-[12px] font-medium text-[#6B7280] mb-1.5">
              결제일 기간
            </label>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={dateStart}
                onChange={(e) => {
                  setDateStart(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="결제일 시작일"
                className="w-full min-w-0 h-10 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[13px] text-[#111827] tabular-nums focus:border-[#2563EB] focus:outline-none"
              />
              <span className="text-[#9CA3AF] shrink-0">~</span>
              <input
                type="date"
                value={dateEnd}
                onChange={(e) => {
                  setDateEnd(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="결제일 종료일"
                className="w-full min-w-0 h-10 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[13px] text-[#111827] tabular-nums focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {/* Department */}
          <div className="md:col-span-2">
            <label
              htmlFor="filter-dept"
              className="block text-[12px] font-medium text-[#6B7280] mb-1.5"
            >
              부서
            </label>
            <select
              id="filter-dept"
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full h-10 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[13px] text-[#111827] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="all">전체 부서</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Category */}
          <div className="md:col-span-2">
            <label
              htmlFor="filter-cat"
              className="block text-[12px] font-medium text-[#6B7280] mb-1.5"
            >
              계정과목
            </label>
            <select
              id="filter-cat"
              value={catFilter}
              onChange={(e) => {
                setCatFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full h-10 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[13px] text-[#111827] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="all">전체 과목</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Keyword search */}
          <div className="md:col-span-3">
            <label
              htmlFor="filter-search"
              className="block text-[12px] font-medium text-[#6B7280] mb-1.5"
            >
              검색
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="filter-search"
                type="text"
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="가맹점명 또는 제출자"
                className="w-full h-10 rounded-lg border border-[#E5E7EB] bg-white pl-9 pr-3 text-[13px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Status Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] text-[#6B7280] mr-1">상태:</span>
            {STATUS_TABS.map((tab) => {
              const isActive = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setCurrentPage(1);
                  }}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[12.5px] font-medium border transition-colors whitespace-nowrap tabular-nums ${
                    isActive
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'bg-white border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={isActive ? 'text-blue-100' : 'text-[#6B7280]'}>
                    ({statusCounts[tab.key]})
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setFlaggedOnly((prev) => !prev);
              setCurrentPage(1);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium border transition-colors whitespace-nowrap ${
              flaggedOnly
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-white border-[#E5E7EB] text-[#6B7280] hover:bg-[#F9FAFB]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            <span>이상 지출만 보기</span>
          </button>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#FAFBFC] text-[12.5px] font-semibold text-[#4B5563]">
                <th className="w-11 py-3 pl-4 pr-2">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectAllPage}
                    aria-label="현재 페이지 전체 선택"
                    className="w-4 h-4 rounded border-[#D1D5DB] text-[#2563EB] accent-[#2563EB] cursor-pointer"
                  />
                </th>
                <th className="py-3 px-3 whitespace-nowrap w-16">증빙</th>
                <th className="py-3 px-3 whitespace-nowrap w-28">결제일</th>
                <th className="py-3 px-3 whitespace-nowrap w-28">제출자</th>
                <th className="py-3 px-3 whitespace-nowrap">가맹점명</th>
                <th className="py-3 px-3 whitespace-nowrap w-24 text-center">계정과목</th>
                <th className="py-3 px-3 whitespace-nowrap w-32 text-right">금액</th>
                <th className="py-3 px-3 whitespace-nowrap w-16 text-center">이상</th>
                <th className="py-3 pl-3 pr-5 whitespace-nowrap w-24 text-center">상태</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-4 pl-4 pr-2">
                      <div className="w-4 h-4 rounded bg-slate-200" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="w-9 h-11 rounded bg-slate-200" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="h-3.5 w-20 rounded bg-slate-200" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="h-3.5 w-14 rounded bg-slate-200 mb-1.5" />
                      <div className="h-3 w-16 rounded bg-slate-100" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="h-3.5 w-36 rounded bg-slate-200" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="h-6 w-14 rounded-full bg-slate-100 mx-auto" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="h-3.5 w-20 rounded bg-slate-200 ml-auto" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="h-4 w-4 rounded bg-slate-100 mx-auto" />
                    </td>
                    <td className="py-4 pl-3 pr-5">
                      <div className="h-6 w-14 rounded-full bg-slate-100 mx-auto" />
                    </td>
                  </tr>
                ))
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-14 px-6 text-center">
                    <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                      <div className="w-11 h-11 rounded-lg bg-[#F3F4F6] text-[#9CA3AF] flex items-center justify-center mb-3">
                        <Inbox className="w-5 h-5" />
                      </div>
                      <p className="text-[14px] font-semibold text-[#111827]">
                        조건에 맞는 지출 내역이 없습니다
                      </p>
                      <p className="text-[12.5px] text-[#6B7280] mt-1">
                        결제일 기간이나 검색어를 변경하여 다시 조회해 보세요.
                      </p>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="mt-4 px-3.5 py-2 rounded-lg border border-[#E5E7EB] bg-white text-[12.5px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                      >
                        필터 초기화
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const isSelected = selectedIds.has(row.id);
                  const statusMeta = STATUS_META[row.status];
                  return (
                    <tr
                      key={row.id}
                      onClick={() => onSelectExpense(row)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#EFF6FF]/80 hover:bg-[#EFF6FF]' : 'hover:bg-[#F9FAFB]'
                      }`}
                    >
                      <td
                        className="py-3.5 pl-4 pr-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRow(row.id)}
                          aria-label={`${row.merchant_name} 선택`}
                          className="w-4 h-4 rounded border-[#D1D5DB] text-[#2563EB] accent-[#2563EB] cursor-pointer"
                        />
                      </td>
                      <td className="py-3.5 px-3">
                        <ReceiptVisual
                          src={row.local_preview_url}
                          merchantName={row.merchant_name}
                          expenseDate={row.expense_date}
                          totalAmount={row.total_amount}
                          vatAmount={row.vat_amount}
                          mode="thumbnail"
                        />
                      </td>
                      <td className="py-3.5 px-3 text-[13px] text-[#374151] tabular-nums whitespace-nowrap">
                        {row.expense_date}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <p className="text-[13.5px] font-semibold text-[#111827] leading-snug">
                          {row.profile?.name || '-'}
                        </p>
                        <p className="text-[12px] text-[#6B7280] leading-snug">
                          {row.department?.name || '-'}
                        </p>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="text-[13.5px] font-semibold text-[#111827] truncate max-w-[240px]">
                          {row.merchant_name}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-medium text-[#4B5563] whitespace-nowrap">
                          {row.category?.name || '-'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right text-[13.5px] font-bold text-[#111827] tabular-nums whitespace-nowrap">
                        {formatKRW(row.total_amount)}
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        {row.is_flagged ? (
                          <span
                            className="inline-flex items-center justify-center text-amber-600"
                            title={row.flag_reason || '이상 지출 의심'}
                          >
                            <AlertTriangle className="w-4 h-4" />
                          </span>
                        ) : (
                          <span className="text-[#9CA3AF] text-[13px]">-</span>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-center">
                        <span
                          className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-full border text-[12px] font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-5 py-3.5 border-t border-[#E5E7EB] bg-white flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-[#6B7280] tabular-nums">
            총 {formatNumber(filteredExpenses.length)}건 중 {rangeStart}–{rangeEnd}건 표시
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="w-8 h-8 rounded-lg border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB] disabled:opacity-40 flex items-center justify-center transition-colors"
              aria-label="이전 페이지"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {Array.from({ length: totalPages }).map((_, idx) => {
              const pageNum = idx + 1;
              const isCurrent = pageNum === safePage;
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setCurrentPage(pageNum)}
                  className={`w-8 h-8 rounded-lg text-[13px] font-medium tabular-nums transition-colors ${
                    isCurrent
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
                  }`}
                >
                  {pageNum}
                </button>
              );
            })}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="w-8 h-8 rounded-lg border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB] disabled:opacity-40 flex items-center justify-center transition-colors"
              aria-label="다음 페이지"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
