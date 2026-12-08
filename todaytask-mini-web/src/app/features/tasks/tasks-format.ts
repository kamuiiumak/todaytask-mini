import { ParamMap } from '@angular/router';
import { SortOrder } from '../../core/models/common.model';
import { TaskStatus } from '../../core/models/task.model';

export interface MonthOption {
  readonly value: string; // YYYY-MM
  readonly label: string;
}

export interface TasksFilterState {
  readonly q: string;
  readonly month: string; // YYYY-MM or ''
  readonly status: TaskStatus | '';
  readonly projectId: string;
  readonly sort: 'taskDate' | 'duration';
  readonly order: SortOrder;
  readonly page: number; // 1-based (>= 1)
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const YEAR_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

const THAI_SHORT_MONTHS: readonly string[] = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const VALID_STATUSES: ReadonlySet<TaskStatus> = new Set([
  'active',
  'completed',
  'pending',
  'closed_without_work',
]);

/** แปลงวันที่ yyyy-MM-dd -> dd/MM/yy ปี พ.ศ. (เช่น 2026-12-02 -> 02/12/69) */
export function formatThaiShortDate(isoDate: string): string {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) {
    return isoDate;
  }

  const year = Number(match[1]);
  const month = match[2];
  const day = match[3];
  const beShortYear = String((year + 543) % 100).padStart(2, '0');
  return `${day}/${month}/${beShortYear}`;
}

/** แปลง YYYY-MM -> ชื่อเดือนย่อ + ปี พ.ศ. (เช่น 2026-12 -> ธ.ค. 2569) */
export function formatThaiMonthLabel(yearMonth: string): string {
  const match = YEAR_MONTH_RE.exec(yearMonth);
  if (!match) {
    return yearMonth;
  }

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  return `${THAI_SHORT_MONTHS[monthIndex]} ${year + 543}`;
}

/** สร้างรายการตัวเลือกเดือนตั้งแต่ +1 เดือนล่วงหน้า ย้อนหลังไป 11 เดือน (เรียงจากใหม่ไปเก่า) */
export function buildMonthOptions(referenceIsoDate: string, includeMonth?: string): MonthOption[] {
  const [refYear, refMonth] = referenceIsoDate.split('-').map(Number);
  const values = new Set<string>();

  for (let offset = 1; offset >= -11; offset--) {
    const date = new Date(Date.UTC(refYear, refMonth - 1 + offset, 1));
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    values.add(`${y}-${m}`);
  }

  if (includeMonth && YEAR_MONTH_RE.test(includeMonth)) {
    values.add(includeMonth);
  }

  return Array.from(values)
    .sort((a, b) => b.localeCompare(a))
    .map((value) => ({
      value,
      label: formatThaiMonthLabel(value),
    }));
}

export function parseTasksQuery(params: ParamMap): TasksFilterState {
  const q = params.get('q')?.trim() ?? '';
  const rawMonth = params.get('month')?.trim() ?? '';
  const month = YEAR_MONTH_RE.test(rawMonth) ? rawMonth : '';

  const rawStatus = params.get('status')?.trim() ?? '';
  const status: TaskStatus | '' = VALID_STATUSES.has(rawStatus as TaskStatus)
    ? (rawStatus as TaskStatus)
    : '';

  const projectId = params.get('projectId')?.trim() ?? '';

  const rawSort = params.get('sort')?.trim();
  const sort: 'taskDate' | 'duration' = rawSort === 'duration' ? 'duration' : 'taskDate';

  const rawOrder = params.get('order')?.trim();
  const order: SortOrder = rawOrder === 'asc' ? 'asc' : 'desc';

  const rawPage = Number(params.get('page'));
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  return {
    q,
    month,
    status,
    projectId,
    sort,
    order,
    page,
  };
}

export function hasActiveFilters(state: TasksFilterState): boolean {
  return Boolean(state.q || state.month || state.status || state.projectId);
}
