export function formatKRW(amount: number | null | undefined): string {
  const value = Number.isFinite(Number(amount)) ? Math.round(Number(amount)) : 0;
  return `${value.toLocaleString('ko-KR')}원`;
}

export function formatManWon(amount: number): string {
  const man = Math.round(amount / 10000);
  return `${man.toLocaleString('ko-KR')}만`;
}

export function formatNumber(amount: number | null | undefined): string {
  const value = Number.isFinite(Number(amount)) ? Math.round(Number(amount)) : 0;
  return value.toLocaleString('ko-KR');
}

export function formatBusinessNumberInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDateTimeKR(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

export function formatMonthLabel(year: number, month: number): string {
  return `${year}년 ${month}월`;
}

export function calculateAutoVat(totalAmount: number): number {
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) return 0;
  return Math.round(totalAmount / 11);
}

export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  if (url.startsWith('blob:') || url.startsWith('/')) return true;
  if (url.startsWith('data:image/jpeg;base64,') || url.startsWith('data:image/png;base64,')) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function downloadCsvWithBom(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
): void {
  const escapeCell = (val: string | number | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\r\n');

  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result);
    };
    reader.onerror = () => reject(new Error('파일을 읽는 중 오류가 발생했습니다.'));
    reader.readAsDataURL(file);
  });
}

export const STATUS_META = {
  draft: {
    label: '임시저장',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotColor: '#6B7280',
  },
  pending: {
    label: '승인대기',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotColor: '#D97706',
  },
  approved: {
    label: '승인',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotColor: '#16A34A',
  },
  rejected: {
    label: '반려',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotColor: '#DC2626',
  },
} as const;

export const APPROVAL_ACTION_LABEL = {
  draft_created: '임시저장 생성 (draft)',
  submitted: '승인 요청 제출 (pending)',
  approved: '최종 승인 (approved)',
  rejected: '반려 처리 (rejected)',
} as const;
