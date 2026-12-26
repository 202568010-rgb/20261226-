import type {
  ApprovalLog,
  Category,
  Department,
  ExpenseWithRelations,
  MonthlyDashboardKpi,
  Profile,
} from '../types/expense';

export const MOCK_DEPARTMENTS: Department[] = [
  { id: 'dept-sales', name: '영업팀', monthly_budget: 22_000_000 },
  { id: 'dept-dev', name: '개발팀', monthly_budget: 15_000_000 },
  { id: 'dept-mkt', name: '마케팅팀', monthly_budget: 11_000_000 },
  { id: 'dept-admin', name: '경영지원팀', monthly_budget: 8_000_000 },
];

export const MOCK_CATEGORIES: Category[] = [
  { id: 'cat-meal', name: '식대', description: '야근 식대, 팀 회식 및 출장 식비' },
  { id: 'cat-transport', name: '교통비', description: '택시, KTX, 대중교통 및 주차비' },
  { id: 'cat-supplies', name: '소모품비', description: '사무용품, 도서 구입 및 소형 비품' },
  { id: 'cat-entertain', name: '접대비', description: '거래처 미팅 및 고객사 식사 접대' },
];

export const MOCK_PROFILES: Profile[] = [
  {
    id: 'user-sykim',
    email: 'sy.kim@smartexpense.co.kr',
    name: '김서연',
    department_id: 'dept-admin',
    role: 'admin',
    avatar_url: null,
    departments: MOCK_DEPARTMENTS[3],
  },
  {
    id: 'user-mjpark',
    email: 'mj.park@smartexpense.co.kr',
    name: '박민준',
    department_id: 'dept-admin',
    role: 'employee',
    avatar_url: null,
    departments: MOCK_DEPARTMENTS[3],
  },
  {
    id: 'user-sjlee',
    email: 'sj.lee@smartexpense.co.kr',
    name: '이서진',
    department_id: 'dept-sales',
    role: 'employee',
    avatar_url: null,
    departments: MOCK_DEPARTMENTS[0],
  },
  {
    id: 'user-hwchoi',
    email: 'hw.choi@smartexpense.co.kr',
    name: '최현우',
    department_id: 'dept-dev',
    role: 'employee',
    avatar_url: null,
    departments: MOCK_DEPARTMENTS[1],
  },
  {
    id: 'user-dejung',
    email: 'de.jung@smartexpense.co.kr',
    name: '정다은',
    department_id: 'dept-sales',
    role: 'employee',
    avatar_url: null,
    departments: MOCK_DEPARTMENTS[0],
  },
  {
    id: 'user-tykang',
    email: 'ty.kang@smartexpense.co.kr',
    name: '강태영',
    department_id: 'dept-mkt',
    role: 'employee',
    avatar_url: null,
    departments: MOCK_DEPARTMENTS[2],
  },
];

function makeExpense(
  id: string,
  userIdx: number,
  deptIdx: number,
  catIdx: number,
  overrides: Partial<ExpenseWithRelations> & {
    expense_date: string;
    merchant_name: string;
    total_amount: number;
    status: ExpenseWithRelations['status'];
  }
): ExpenseWithRelations {
  const profile = MOCK_PROFILES[userIdx];
  const department = MOCK_DEPARTMENTS[deptIdx];
  const category = MOCK_CATEGORIES[catIdx];
  const vat = overrides.vat_amount ?? Math.round(overrides.total_amount / 11);
  return {
    id,
    user_id: profile.id,
    department_id: department.id,
    category_id: category.id,
    receipt_path: `receipts/${overrides.expense_date.slice(0, 7).replace('-', '/')}/rcpt_${id.slice(-4)}.jpg`,
    receipt_file_size: 1_150_000 + (parseInt(id.slice(-2), 10) || 3) * 45_000,
    business_number: '220-88-91823',
    vat_amount: vat,
    memo: null,
    ai_confidence: 96,
    is_flagged: false,
    flag_reason: null,
    rejection_reason: null,
    submitted_at: overrides.status === 'draft' ? null : `${overrides.expense_date}T19:45:00+09:00`,
    created_at: `${overrides.expense_date}T19:42:00+09:00`,
    profile,
    department,
    category,
    ...overrides,
  };
}

// 24 December 2026 expenses: 3 draft, 8 pending, 11 approved, 2 rejected
export const MOCK_EXPENSES: ExpenseWithRelations[] = [
  makeExpense('exp-1024', 1, 3, 0, {
    expense_date: '2026-12-22',
    merchant_name: '(주)우아한형제들 배민법인',
    business_number: '220-88-91823',
    total_amount: 148_500,
    vat_amount: 13_500,
    memo: '경영지원팀 12월 결산 야근 식대 (김서연, 박민준, 이지훈 외 2명)',
    ai_confidence: 96,
    is_flagged: true,
    flag_reason: '동일 결제일(2026-12-22)·동일 금액(148,500원) 내역이 이미 1건 등록되어 있습니다.',
    status: 'pending',
    receipt_path: 'receipts/2026/12/rcpt_8841.jpg',
    receipt_file_size: 1_468_006,
  }),
  makeExpense('exp-1023', 2, 0, 1, {
    expense_date: '2026-12-21',
    merchant_name: '카카오모빌리티 택시',
    business_number: '214-88-01928',
    total_amount: 34_200,
    vat_amount: 3_109,
    memo: '여의도 고객사 미팅 복귀 택시비',
    ai_confidence: 98,
    status: 'approved',
  }),
  makeExpense('exp-1022', 3, 1, 2, {
    expense_date: '2026-12-20',
    merchant_name: '교보문고 광화문점',
    business_number: '102-81-11670',
    total_amount: 86_000,
    vat_amount: 7_818,
    memo: '개발팀 기술 서적 구매 (TypeScript 및 PostgreSQL)',
    ai_confidence: 95,
    status: 'draft',
  }),
  makeExpense('exp-1021', 4, 0, 3, {
    expense_date: '2026-12-19',
    merchant_name: '스시코우지 삼성점',
    business_number: '211-86-54321',
    total_amount: 420_000,
    vat_amount: 38_182,
    memo: '신규 엔터프라이즈 파트너사 임원 만찬',
    ai_confidence: 94,
    is_flagged: true,
    flag_reason: '1회 접대비 사내 한도(300,000원) 초과 지출입니다.',
    status: 'rejected',
    rejection_reason: '1회 접대비 한도(30만원) 초과로 사전 품의서 첨부 후 재제출 부탁드립니다.',
  }),
  makeExpense('exp-1020', 5, 2, 0, {
    expense_date: '2026-12-18',
    merchant_name: '스타벅스커피코리아',
    business_number: '201-81-21515',
    total_amount: 28_500,
    vat_amount: 2_591,
    memo: '캠페인 기획 회의 음료 (마케팅팀 5명)',
    ai_confidence: 99,
    status: 'approved',
  }),
  makeExpense('exp-1019', 1, 3, 0, {
    expense_date: '2026-12-22',
    merchant_name: '(주)우아한형제들 배민법인',
    business_number: '220-88-91823',
    total_amount: 148_500,
    vat_amount: 13_500,
    memo: '경영지원팀 야근 저녁 식사 (중복 확인 필요)',
    ai_confidence: 96,
    is_flagged: true,
    flag_reason: '동일 결제일(2026-12-22)·동일 금액(148,500원) 중복 청구 의심 건입니다.',
    status: 'pending',
  }),
  makeExpense('exp-1018', 2, 0, 3, {
    expense_date: '2026-12-17',
    merchant_name: '강남불고기 본점',
    business_number: '120-87-33412',
    total_amount: 264_000,
    vat_amount: 24_000,
    memo: 'A사 연간 계약 갱신 기념 실무진 식사',
    ai_confidence: 97,
    status: 'pending',
  }),
  makeExpense('exp-1017', 3, 1, 2, {
    expense_date: '2026-12-17',
    merchant_name: '쿠팡(주)',
    business_number: '120-88-00767',
    total_amount: 129_000,
    vat_amount: 11_727,
    memo: '모니터 암 및 USB-C 멀티 허브 구매',
    ai_confidence: 95,
    status: 'approved',
  }),
  makeExpense('exp-1016', 5, 2, 1, {
    expense_date: '2026-12-16',
    merchant_name: '코레일 KTX',
    business_number: '314-82-10024',
    total_amount: 119_600,
    vat_amount: 10_873,
    memo: '부산 B2B 컨퍼런스 왕복 KTX 승차권',
    ai_confidence: 99,
    status: 'approved',
  }),
  makeExpense('exp-1015', 4, 0, 1, {
    expense_date: '2026-12-15',
    merchant_name: '티머니 택시',
    business_number: '104-81-83559',
    total_amount: 22_800,
    vat_amount: 2_073,
    memo: '판교 고객사 방문 후 복귀',
    ai_confidence: 93,
    status: 'pending',
  }),
  makeExpense('exp-1014', 3, 1, 0, {
    expense_date: '2026-12-14',
    merchant_name: '봉피양 역삼점',
    business_number: '220-85-77102',
    total_amount: 98_000,
    vat_amount: 8_909,
    memo: '배포 작업 야근 식대 (개발팀 3명)',
    ai_confidence: 97,
    status: 'approved',
  }),
  makeExpense('exp-1013', 0, 3, 2, {
    expense_date: '2026-12-13',
    merchant_name: '알파문구 강남역점',
    business_number: '220-02-98114',
    total_amount: 54_000,
    vat_amount: 4_909,
    memo: '회의실 화이트보드 마커 및 복사용지',
    ai_confidence: 98,
    status: 'approved',
  }),
  makeExpense('exp-1012', 5, 2, 3, {
    expense_date: '2026-12-12',
    merchant_name: '오스테리아 꼬또 청담',
    business_number: '211-88-40129',
    total_amount: 278_000,
    vat_amount: 25_273,
    memo: '미디어 에이전시 파트너십 미팅 식사',
    ai_confidence: 92,
    status: 'pending',
  }),
  makeExpense('exp-1011', 2, 0, 0, {
    expense_date: '2026-12-11',
    merchant_name: '투썸플레이스 선릉점',
    business_number: '220-81-60348',
    total_amount: 31_400,
    vat_amount: 2_855,
    memo: '영업팀 주간 파이프라인 미팅 다과',
    ai_confidence: 97,
    status: 'approved',
  }),
  makeExpense('exp-1010', 1, 3, 2, {
    expense_date: '2026-12-10',
    merchant_name: '이마트24 테헤란로점',
    business_number: '206-86-50913',
    total_amount: 46_200,
    vat_amount: 4_200,
    memo: '탕비실 생수 및 간식 보충',
    ai_confidence: 96,
    status: 'draft',
  }),
  makeExpense('exp-1009', 4, 0, 0, {
    expense_date: '2026-12-09',
    merchant_name: '본도시락 삼성점',
    business_number: '119-86-22411',
    total_amount: 112_000,
    vat_amount: 10_182,
    memo: '고객사 워크숍 점심 도시락 8인분',
    ai_confidence: 95,
    status: 'pending',
  }),
  makeExpense('exp-1008', 3, 1, 1, {
    expense_date: '2026-12-08',
    merchant_name: '카카오모빌리티 택시',
    business_number: '214-88-01928',
    total_amount: 18_600,
    vat_amount: 1_691,
    memo: 'IDC 센터 긴급 점검 이동',
    ai_confidence: 99,
    status: 'approved',
  }),
  makeExpense('exp-1007', 5, 2, 2, {
    expense_date: '2026-12-07',
    merchant_name: '아이코닉 디자인 문구',
    business_number: '214-86-99104',
    total_amount: 64_500,
    vat_amount: 5_864,
    memo: '연말 행사 네임택 및 증정용 다이어리',
    ai_confidence: 91,
    status: 'draft',
  }),
  makeExpense('exp-1006', 2, 0, 3, {
    expense_date: '2026-12-06',
    merchant_name: '한우리 본점',
    business_number: '211-81-52881',
    total_amount: 245_000,
    vat_amount: 22_273,
    memo: '잠재 고객사 CPO 초청 오찬',
    ai_confidence: 96,
    status: 'approved',
  }),
  makeExpense('exp-1005', 1, 3, 1, {
    expense_date: '2026-12-05',
    merchant_name: '에스알 SRT',
    business_number: '305-86-31590',
    total_amount: 105_200,
    vat_amount: 9_564,
    memo: '대전 지사 결산 점검 출장 왕복',
    ai_confidence: 98,
    status: 'pending',
  }),
  makeExpense('exp-1004', 4, 0, 2, {
    expense_date: '2026-12-04',
    merchant_name: '교보문고 광화문점',
    business_number: '102-81-11670',
    total_amount: 72_000,
    vat_amount: 6_545,
    memo: 'B2B 세일즈 전략 도서 구매',
    ai_confidence: 94,
    status: 'rejected',
    rejection_reason: '영수증 이미지 하단 승인번호가 식별되지 않아 원본 재촬영이 필요합니다.',
  }),
  makeExpense('exp-1003', 3, 1, 0, {
    expense_date: '2026-12-03',
    merchant_name: '스타벅스커피코리아',
    business_number: '201-81-21515',
    total_amount: 41_000,
    vat_amount: 3_727,
    memo: '스프린트 회고 커피 및 디저트',
    ai_confidence: 99,
    status: 'approved',
  }),
  makeExpense('exp-1002', 5, 2, 0, {
    expense_date: '2026-12-02',
    merchant_name: '(주)우아한형제들 배민법인',
    business_number: '220-88-91823',
    total_amount: 168_000,
    vat_amount: 15_273,
    memo: '마케팅팀 연말 캠페인 런칭 야근 식대',
    ai_confidence: 97,
    status: 'pending',
  }),
  makeExpense('exp-1001', 0, 3, 0, {
    expense_date: '2026-12-01',
    merchant_name: '을밀대 강남점',
    business_number: '220-01-44312',
    total_amount: 88_000,
    vat_amount: 8_000,
    memo: '경영지원팀 12월 킥오프 점심 식사',
    ai_confidence: 98,
    status: 'approved',
  }),
];

export const MOCK_APPROVAL_LOGS: ApprovalLog[] = [
  {
    id: 'log-1',
    expense_id: 'exp-1024',
    actor_id: 'user-mjpark',
    action: 'submitted',
    comment: '12월 결산 야근 식대 승인 요청드립니다.',
    acted_at: '2026-12-22T19:45:00+09:00',
    actor: MOCK_PROFILES[1],
  },
  {
    id: 'log-2',
    expense_id: 'exp-1024',
    actor_id: 'user-mjpark',
    action: 'draft_created',
    comment: 'AI 영수증 자동 인식 결과 저장',
    acted_at: '2026-12-22T19:42:00+09:00',
    actor: MOCK_PROFILES[1],
  },
  {
    id: 'log-3',
    expense_id: 'exp-1021',
    actor_id: 'user-sykim',
    action: 'rejected',
    comment: '1회 접대비 한도(30만원) 초과로 사전 품의서 첨부 후 재제출 부탁드립니다.',
    acted_at: '2026-12-20T11:20:00+09:00',
    actor: MOCK_PROFILES[0],
  },
  {
    id: 'log-4',
    expense_id: 'exp-1021',
    actor_id: 'user-dejung',
    action: 'submitted',
    comment: '파트너사 임원 만찬 비용 청구',
    acted_at: '2026-12-19T22:10:00+09:00',
    actor: MOCK_PROFILES[4],
  },
  {
    id: 'log-5',
    expense_id: 'exp-1023',
    actor_id: 'user-sykim',
    action: 'approved',
    comment: '적격 증빙 확인 완료',
    acted_at: '2026-12-22T09:15:00+09:00',
    actor: MOCK_PROFILES[0],
  },
];

// Screenshot-aligned dashboard summary baseline for fallback mode
export const MOCK_MONTHLY_TREND = [
  { month: '7월', year: 2026, monthNum: 7, total: 36_800_000, prevTrend: 37_200_000 },
  { month: '8월', year: 2026, monthNum: 8, total: 40_400_000, prevTrend: 40_600_000 },
  { month: '9월', year: 2026, monthNum: 9, total: 35_900_000, prevTrend: 35_900_000 },
  { month: '10월', year: 2026, monthNum: 10, total: 42_100_000, prevTrend: 42_400_000 },
  { month: '11월', year: 2026, monthNum: 11, total: 39_530_000, prevTrend: 41_400_000 },
  { month: '12월', year: 2026, monthNum: 12, total: 42_850_000, prevTrend: 44_900_000 },
];

export const MOCK_DEPT_SPENT: Record<string, number> = {
  'dept-sales': 18_400_000,
  'dept-dev': 11_250_000,
  'dept-mkt': 8_100_000,
  'dept-admin': 5_100_000,
};

export const MOCK_CATEGORY_BREAKDOWN = [
  { id: 'cat-meal', name: '식대', ratio: 42, amount: 17_997_000, color: '#2563EB' },
  { id: 'cat-transport', name: '교통비', ratio: 24, amount: 10_284_000, color: '#0D9488' },
  { id: 'cat-supplies', name: '소모품비', ratio: 19, amount: 8_141_500, color: '#D97706' },
  { id: 'cat-entertain', name: '접대비', ratio: 15, amount: 6_427_500, color: '#64748B' },
];

export const MOCK_TOP_MERCHANTS = [
  { name: '(주)우아한형제들 배민법인', count: 24, amount: 3_840_000, isFlagged: true },
  { name: '카카오모빌리티 택시', count: 42, amount: 2_615_000, isFlagged: false },
  { name: '스시코우지 삼성점', count: 6, amount: 2_480_000, isFlagged: true },
  { name: '스타벅스커피코리아', count: 58, amount: 1_920_000, isFlagged: false },
  { name: '교보문고 광화문점', count: 11, amount: 1_145_000, isFlagged: false },
];

export function computeMockDashboardKpi(
  targetDepartmentId: string | null,
  period: 'month' | 'quarter' | 'year'
): MonthlyDashboardKpi {
  const multiplier = period === 'month' ? 1 : period === 'quarter' ? 2.86 : 10.6;
  const totalBudgetBase = targetDepartmentId
    ? MOCK_DEPARTMENTS.find((d) => d.id === targetDepartmentId)?.monthly_budget || 0
    : MOCK_DEPARTMENTS.reduce((sum, d) => sum + d.monthly_budget, 0);

  const spentBase = targetDepartmentId
    ? MOCK_DEPT_SPENT[targetDepartmentId] || 0
    : Object.values(MOCK_DEPT_SPENT).reduce((sum, v) => sum + v, 0);

  const totalSpent = Math.round(spentBase * multiplier);
  const totalBudget = Math.round(totalBudgetBase * multiplier);
  const prevSpent = Math.round(totalSpent / 1.084);
  const momRate = prevSpent > 0 ? Number((((totalSpent - prevSpent) / prevSpent) * 100).toFixed(1)) : 0;

  const filtered = targetDepartmentId
    ? MOCK_EXPENSES.filter((e) => e.department_id === targetDepartmentId)
    : MOCK_EXPENSES;

  const pendingItems = filtered.filter((e) => e.status === 'pending');
  const flaggedCount = filtered.filter((e) => e.is_flagged).length;

  return {
    total_spent: totalSpent,
    prev_spent: prevSpent,
    mom_rate: momRate,
    pending_count: targetDepartmentId ? pendingItems.length : 18,
    pending_amount: targetDepartmentId
      ? pendingItems.reduce((sum, e) => sum + e.total_amount, 0)
      : 4_320_000,
    flagged_count: targetDepartmentId ? flaggedCount : 3,
    total_budget: totalBudget,
    budget_rate: totalBudget > 0 ? Number(((totalSpent / totalBudget) * 100).toFixed(1)) : 0,
  };
}
