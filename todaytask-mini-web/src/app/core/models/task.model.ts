import { SortOrder } from './common.model';

/**
 * สถานะงานตามลำดับความสำคัญในหัวข้อ A4 (บนชนะล่าง):
 * 1. closed_without_work ("ปิดโดยไม่ได้ทำ")
 * 2. completed ("เสร็จแล้ว")
 * 3. pending เมื่อ taskDate < วันนี้ ("ค้าง")
 * 4. active อื่นๆ ("กำลังทำ")
 */
export type TaskStatus = 'closed_without_work' | 'completed' | 'pending' | 'active';

export interface TaskProjectRef {
  id: string;
  code: string;
  name: string;
  color: string;
}

export interface TaskCategoryRef {
  id: string;
  nameTh: string;
  nameEn: string;
}

export interface TaskDto {
  id: string;
  title: string;
  description: string | null;
  taskDate: string; // yyyy-MM-dd
  duration: number;
  status: TaskStatus;
  completedAt: string | null;
  project: TaskProjectRef;
  category: TaskCategoryRef;
}

export interface DailyTasksDto {
  date: string;
  items: TaskDto[];
  totalHours: number;
  completedCount: number;
  totalCount: number;
}

export interface CreateTaskRequest {
  title: string;
  description: string | null;
  projectId: string;
  categoryId: string;
  taskDate: string; // yyyy-MM-dd
  duration: number;
}

export interface UpdateTaskRequest {
  title: string;
  description: string | null;
  projectId: string;
  categoryId: string;
  taskDate: string; // yyyy-MM-dd
  duration: number;
}

export interface CompleteTaskRequest {
  duration: number;
}

export interface DeleteTaskRequest {
  reason: string;
}

export interface TaskSummaryDto {
  active: number;
  completed: number;
  pending: number;
  closedWithoutWork: number;
  total: number;
}

export interface TaskQueryParams {
  q?: string;
  month?: string; // YYYY-MM
  status?: TaskStatus | '';
  projectId?: string;
  sort?: 'taskDate' | 'duration';
  order?: SortOrder;
  page?: number;
  pageSize?: number;
}
