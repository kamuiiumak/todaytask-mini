import { TASK_RULES } from '../../core/config/task-rules';
import { DailyTasksDto, TaskDto } from '../../core/models/task.model';

export const DEFAULT_PROJECT_COLOR = '#64748b';
export const UNKNOWN_PROJECT_LABEL = 'ไม่ระบุโครงการ';

export interface ProjectTaskGroup {
  readonly key: string;
  readonly code: string;
  readonly name: string;
  readonly color: string;
  readonly tasks: readonly TaskDto[];
  readonly totalHours: number;
}

export interface DaySummary {
  /** จำนวนงานของวัน (ไม่นับงานที่ปิดโดยไม่ได้ทำ) */
  readonly totalCount: number;
  /** จำนวนงานที่ปิดแล้ว (completed) */
  readonly completedCount: number;
  /** เปอร์เซ็นต์งานที่ปิดแล้ว 0-100 */
  readonly percent: number;
  readonly totalHours: number;
  /** R7: ชั่วโมงรวมเกิน MAX_DAILY_HOURS_SOFT (9 ชม.) */
  readonly overSoftLimit: boolean;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** งานที่ปิดแล้ว: ห้ามแก้ไข (R9) */
export function isTaskClosed(task: Pick<TaskDto, 'status'>): boolean {
  return task.status === 'completed' || task.status === 'closed_without_work';
}

export function summarizeDay(tasks: readonly TaskDto[]): DaySummary {
  const counted = tasks.filter((task) => task.status !== 'closed_without_work');
  const completedCount = counted.filter((task) => task.status === 'completed').length;
  const totalHours = round2(counted.reduce((sum, task) => sum + task.duration, 0));

  return {
    totalCount: counted.length,
    completedCount,
    percent: counted.length === 0 ? 0 : Math.round((completedCount / counted.length) * 100),
    totalHours,
    overSoftLimit: totalHours > TASK_RULES.MAX_DAILY_HOURS_SOFT,
  };
}

export function summarizeDaily(daily: DailyTasksDto): DaySummary {
  const percent =
    daily.totalCount === 0 ? 0 : Math.round((daily.completedCount / daily.totalCount) * 100);

  return {
    totalCount: daily.totalCount,
    completedCount: daily.completedCount,
    percent,
    totalHours: daily.totalHours,
    overSoftLimit: daily.totalHours > TASK_RULES.MAX_DAILY_HOURS_SOFT,
  };
}

/** จัดกลุ่มงานตามโครงการ เรียงกลุ่มตามรหัสโครงการ (คงลำดับงานเดิมในแต่ละกลุ่ม) */
export function groupTasksByProject(tasks: readonly TaskDto[]): ProjectTaskGroup[] {
  const buckets = new Map<string, TaskDto[]>();

  for (const task of tasks) {
    const bucket = buckets.get(task.project.id);
    if (bucket) {
      bucket.push(task);
    } else {
      buckets.set(task.project.id, [task]);
    }
  }

  const groups: ProjectTaskGroup[] = [];
  for (const [key, bucket] of buckets) {
    const first = bucket[0];
    groups.push({
      key,
      code: first.project.code || UNKNOWN_PROJECT_LABEL,
      name: first.project.name || '',
      color: first.project.color || DEFAULT_PROJECT_COLOR,
      tasks: bucket,
      totalHours: round2(bucket.reduce((sum, task) => sum + task.duration, 0)),
    });
  }

  return groups.sort((a, b) => a.code.localeCompare(b.code));
}
