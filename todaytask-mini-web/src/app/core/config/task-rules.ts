import { ProjectStatus } from '../models/project.model';
import { TaskStatus } from '../models/task.model';

export const TASK_RULES = {
  MAX_TITLE_CHARS: 255, // R1
  MIN_DESCRIPTION_CHARS: 15, // R4 (บังคับเฉพาะเมื่อกรอก)
  MIN_HOURS_PER_ENTRY: 0.25, // R5
  HOUR_STEP: 0.25, // R5
  BACKDATE_LIMIT_DAYS: 5, // R6
  MAX_DAILY_HOURS_SOFT: 9, // R7: เตือนสีส้ม
  MAX_DAILY_HOURS_HARD: 14, // R8: บล็อก
  MIN_DELETE_REASON_CHARS: 10, // R10: Soft delete
  SEARCH_DEBOUNCE_MS: 300,
  DEFAULT_PAGE_SIZE: 20,
} as const;

export const PROJECT_RULES = {
  CODE_REGEX: /^[A-Z0-9-]{1,20}$/, // P1
  CODE_MAX_LENGTH: 20, // P1
  STATUSES: ['active', 'on_hold', 'completed'] as const satisfies readonly ProjectStatus[], // P2
  ALLOW_DELETE: false, // P3
} as const;

export const CATEGORY_RULES = {
  REQUIRE_THAI_AND_ENGLISH_NAME: true, // C1
  ALLOW_DELETE_ONLY_WHEN_ZERO_TASKS: true, // C2
} as const;

export interface TaskStatusMeta {
  readonly status: TaskStatus;
  readonly label: string;
  readonly priority: number;
  readonly tone: 'neutral' | 'success' | 'warning' | 'info';
}

/**
 * ลำดับความสำคัญของสถานะงานจากบนลงล่าง (บนชนะล่าง) ตาม SPEC.md
 */
export const TASK_STATUS_PRIORITY: readonly TaskStatusMeta[] = [
  {
    status: 'closed_without_work',
    label: 'ปิดโดยไม่ได้ทำ',
    priority: 1,
    tone: 'neutral',
  },
  {
    status: 'completed',
    label: 'เสร็จแล้ว',
    priority: 2,
    tone: 'success',
  },
  {
    status: 'pending',
    label: 'ค้าง',
    priority: 3,
    tone: 'warning',
  },
  {
    status: 'active',
    label: 'กำลังทำ',
    priority: 4,
    tone: 'info',
  },
] as const;

export const TASK_STATUS_META_MAP: Readonly<Record<TaskStatus, TaskStatusMeta>> = {
  closed_without_work: TASK_STATUS_PRIORITY[0],
  completed: TASK_STATUS_PRIORITY[1],
  pending: TASK_STATUS_PRIORITY[2],
  active: TASK_STATUS_PRIORITY[3],
};

export interface TaskStatusInput {
  readonly status?: TaskStatus;
  readonly isClosedWithoutWork?: boolean;
  readonly isCompleted?: boolean;
  readonly completedAt?: string | null;
  readonly taskDate: string; // yyyy-MM-dd
}

/**
 * คืนค่าวันที่ปัจจุบันในรูปแบบ YYYY-MM-DD ตามเวลาท้องถิ่น
 */
export function getTodayIsoDate(referenceDate: Date = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const day = String(referenceDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * คำนวณสถานะงานตามลำดับความสำคัญในหัวข้อ A4 (บนชนะล่าง):
 * 1. closed_without_work -> "ปิดโดยไม่ได้ทำ"
 * 2. completed           -> "เสร็จแล้ว"
 * 3. taskDate < วันนี้    -> "ค้าง" (pending)
 * 4. อื่นๆ                -> "กำลังทำ" (active)
 */
export function calculateTaskStatus(
  task: TaskStatusInput,
  todayIsoDate: string = getTodayIsoDate(),
): TaskStatus {
  if (task.isClosedWithoutWork || task.status === 'closed_without_work') {
    return 'closed_without_work';
  }

  if (task.isCompleted || Boolean(task.completedAt) || task.status === 'completed') {
    return 'completed';
  }

  if (task.taskDate < todayIsoDate) {
    return 'pending';
  }

  return 'active';
}
