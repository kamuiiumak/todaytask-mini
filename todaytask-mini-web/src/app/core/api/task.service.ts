import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import {
  calculateTaskStatus,
  getTodayIsoDate,
  TASK_RULES,
  TaskStatusInput,
} from '../config/task-rules';
import { SKIP_ERROR_SNACKBAR } from '../interceptors/problem-details.interceptor';
import { PagedResult } from '../models/common.model';
import {
  CompleteTaskRequest,
  CreateTaskRequest,
  DailyTasksDto,
  DeleteTaskRequest,
  TaskDto,
  TaskQueryParams,
  TaskStatus,
  TaskSummaryDto,
  UpdateTaskRequest,
} from '../models/task.model';
import { API_BASE_URL, USE_MOCK_DATA } from './api.tokens';
import {
  buildHttpParams,
  createProblemError,
  MockDataStore,
  MockTaskRecord,
  shiftIsoDate,
} from './mock-data.store';

export { calculateTaskStatus };

@Injectable({ providedIn: 'root' })
export class TaskService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly useMockData = inject(USE_MOCK_DATA);
  private readonly store = inject(MockDataStore);

  calculateStatus(task: TaskStatusInput, todayIsoDate: string = getTodayIsoDate()): TaskStatus {
    return calculateTaskStatus(task, todayIsoDate);
  }

  getTasks(query: TaskQueryParams = {}): Observable<PagedResult<TaskDto>> {
    if (!this.useMockData) {
      const params = buildHttpParams({
        q: query.q?.trim(),
        month: query.month,
        status: query.status,
        projectId: query.projectId,
        sort: query.sort,
        order: query.order,
        page: query.page,
        pageSize: query.pageSize,
      });
      return this.http.get<PagedResult<TaskDto>>(`${this.baseUrl}/tasks`, { params });
    }

    const enriched = this.store.activeTaskRecords.map((t) => this.store.enrichTask(t));
    const filtered = this.applyFilters(enriched, query);
    const sorted = this.applySort(filtered, query.sort, query.order);

    const pageSize = query.pageSize ?? TASK_RULES.DEFAULT_PAGE_SIZE;
    const page = Math.max(1, query.page ?? 1);
    const startIndex = (page - 1) * pageSize;
    const items = sorted.slice(startIndex, startIndex + pageSize);
    const totalHours = Math.round(filtered.reduce((sum, t) => sum + t.duration, 0) * 100) / 100;

    return of({
      items,
      page,
      pageSize,
      totalItems: filtered.length,
      totalHours,
    });
  }

  getTasksByDate(date: string): Observable<DailyTasksDto> {
    if (!this.useMockData) {
      const params = buildHttpParams({ date });
      return this.http.get<DailyTasksDto>(`${this.baseUrl}/tasks/daily`, { params });
    }

    const items = this.store.activeTaskRecords
      .map((t) => this.store.enrichTask(t))
      .filter((t) => t.taskDate === date);
    const totalHours = Math.round(items.reduce((sum, t) => sum + t.duration, 0) * 100) / 100;
    const completedCount = items.filter((t) => t.status === 'completed').length;

    return of({
      date,
      items,
      totalHours,
      completedCount,
      totalCount: items.length,
    });
  }

  getSummary(
    query: Omit<TaskQueryParams, 'status' | 'page' | 'pageSize' | 'sort' | 'order'> = {},
  ): Observable<TaskSummaryDto> {
    if (!this.useMockData) {
      const params = buildHttpParams({
        q: query.q?.trim(),
        month: query.month,
        projectId: query.projectId,
      });
      return this.http.get<TaskSummaryDto>(`${this.baseUrl}/tasks/summary`, { params });
    }

    const enriched = this.store.activeTaskRecords.map((t) => this.store.enrichTask(t));
    const filtered = this.applyFilters(enriched, query);

    const summary: TaskSummaryDto = {
      active: 0,
      completed: 0,
      pending: 0,
      closedWithoutWork: 0,
      total: filtered.length,
    };

    for (const task of filtered) {
      if (task.status === 'active') summary.active += 1;
      else if (task.status === 'completed') summary.completed += 1;
      else if (task.status === 'pending') summary.pending += 1;
      else if (task.status === 'closed_without_work') summary.closedWithoutWork += 1;
    }

    return of(summary);
  }

  getTaskById(id: string): Observable<TaskDto> {
    if (!this.useMockData) {
      return this.http.get<TaskDto>(`${this.baseUrl}/tasks/${id}`);
    }

    const existing = this.store.activeTaskRecords.find((t) => t.id === id);
    if (!existing) {
      return createProblemError(404, 'ไม่พบงาน', `ไม่พบงานรหัสอ้างอิง ${id}`);
    }

    return of(this.store.enrichTask(existing));
  }

  createTask(request: CreateTaskRequest): Observable<TaskDto> {
    if (!this.useMockData) {
      return this.http.post<TaskDto>(`${this.baseUrl}/tasks`, request);
    }

    const validationError = this.validateTaskRequest(request);
    if (validationError) {
      return validationError;
    }

    const created: MockTaskRecord = {
      id: this.store.generateId('task'),
      title: request.title.trim(),
      description: request.description?.trim() ? request.description.trim() : null,
      projectId: request.projectId,
      categoryId: request.categoryId,
      taskDate: request.taskDate,
      duration: request.duration ?? 0,
      status: calculateTaskStatus({ taskDate: request.taskDate }),
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    };

    this.store.tasks = [created, ...this.store.tasks];
    return of(this.store.enrichTask(created));
  }

  updateTask(id: string, request: UpdateTaskRequest): Observable<TaskDto> {
    if (!this.useMockData) {
      return this.http.put<TaskDto>(`${this.baseUrl}/tasks/${id}`, request);
    }

    const existing = this.store.activeTaskRecords.find((t) => t.id === id);
    if (!existing) {
      return createProblemError(404, 'ไม่พบงาน', `ไม่พบงานรหัสอ้างอิง ${id}`);
    }

    const currentStatus = calculateTaskStatus({
      status: existing.status,
      completedAt: existing.completedAt,
      taskDate: existing.taskDate,
    });
    if (currentStatus === 'completed' || currentStatus === 'closed_without_work') {
      return createProblemError(409, 'ไม่สามารถแก้ไขงานได้', 'งานนี้ปิดแล้ว ไม่สามารถแก้ไขได้');
    }

    const validationError = this.validateTaskRequest(request, id);
    if (validationError) {
      return validationError;
    }

    const updated: MockTaskRecord = {
      ...existing,
      title: request.title.trim(),
      description: request.description?.trim() ? request.description.trim() : null,
      projectId: request.projectId,
      categoryId: request.categoryId,
      taskDate: request.taskDate,
      duration: request.duration ?? 0,
      status: calculateTaskStatus({
        isClosedWithoutWork: false,
        isCompleted: false,
        taskDate: request.taskDate,
      }),
    };

    this.store.tasks = this.store.tasks.map((t) => (t.id === id ? updated : t));
    return of(this.store.enrichTask(updated));
  }

  completeTask(
    id: string,
    request: CompleteTaskRequest,
    options?: { skipErrorSnackbar?: boolean },
  ): Observable<TaskDto> {
    if (!this.useMockData) {
      const context = options?.skipErrorSnackbar
        ? new HttpContext().set(SKIP_ERROR_SNACKBAR, true)
        : undefined;
      return this.http.patch<TaskDto>(`${this.baseUrl}/tasks/${id}/complete`, request, { context });
    }

    const existing = this.store.activeTaskRecords.find((t) => t.id === id);
    if (!existing) {
      return createProblemError(404, 'ไม่พบงาน', `ไม่พบงานรหัสอ้างอิง ${id}`);
    }

    const currentStatus = calculateTaskStatus({
      status: existing.status,
      completedAt: existing.completedAt,
      taskDate: existing.taskDate,
    });
    if (currentStatus === 'closed_without_work') {
      return createProblemError(409, 'ไม่สามารถปิดงานได้', 'งานนี้ถูกปิดโดยไม่ได้ทำแล้ว');
    }

    const durationError = this.validateDuration(request.duration, existing.taskDate, id, true);
    if (durationError) {
      return durationError;
    }

    const completedAt = new Date().toISOString();
    const completed: MockTaskRecord = {
      ...existing,
      duration: request.duration,
      completedAt,
      status: calculateTaskStatus({
        isCompleted: true,
        completedAt,
        status: 'completed',
        taskDate: existing.taskDate,
      }),
    };

    this.store.tasks = this.store.tasks.map((t) => (t.id === id ? completed : t));
    return of(this.store.enrichTask(completed));
  }

  /** R10 & R11: Soft delete งานที่ลบจะหายไปจากทุกหน้าและไม่ถูกนับในชั่วโมงรวม */
  softDeleteTask(id: string, request: DeleteTaskRequest): Observable<void> {
    if (!this.useMockData) {
      return this.http.delete<void>(`${this.baseUrl}/tasks/${id}`, { body: request });
    }

    const existing = this.store.activeTaskRecords.find((t) => t.id === id);
    if (!existing) {
      return createProblemError(404, 'ไม่พบงาน', `ไม่พบงานรหัสอ้างอิง ${id}`);
    }

    const reason = request.reason.trim();
    if (reason.length < TASK_RULES.MIN_DELETE_REASON_CHARS) {
      const message = `กรุณาระบุเหตุผลอย่างน้อย ${TASK_RULES.MIN_DELETE_REASON_CHARS} ตัวอักษร`;
      return createProblemError(400, 'ข้อมูลไม่ถูกต้อง', message, {
        reason: [message],
      });
    }

    const deleted: MockTaskRecord = {
      ...existing,
      deletedAt: new Date().toISOString(),
      deleteReason: reason,
    };

    this.store.tasks = this.store.tasks.map((t) => (t.id === id ? deleted : t));
    return of(undefined);
  }

  private applyFilters(tasks: TaskDto[], query: TaskQueryParams): TaskDto[] {
    const q = query.q?.trim().toLowerCase();

    return tasks.filter((task) => {
      if (q && !task.title.toLowerCase().includes(q)) {
        return false;
      }
      if (query.month && !task.taskDate.startsWith(query.month)) {
        return false;
      }
      if (query.status && task.status !== query.status) {
        return false;
      }
      if (query.projectId && task.project.id !== query.projectId) {
        return false;
      }
      return true;
    });
  }

  private applySort(
    tasks: TaskDto[],
    sort?: 'taskDate' | 'duration',
    order: 'asc' | 'desc' = 'desc',
  ): TaskDto[] {
    if (!sort) {
      return tasks;
    }

    const direction = order === 'asc' ? 1 : -1;
    return [...tasks].sort((a, b) => {
      if (sort === 'taskDate') {
        return a.taskDate.localeCompare(b.taskDate) * direction;
      }
      return (a.duration - b.duration) * direction;
    });
  }

  private validateTaskRequest(
    request: CreateTaskRequest | UpdateTaskRequest,
    excludeTaskId?: string,
  ): Observable<never> | null {
    const errors: Record<string, string[]> = {};
    const title = request.title.trim();

    if (!title) {
      errors['title'] = ['กรุณาระบุชื่องาน'];
    } else if (title.length > TASK_RULES.MAX_TITLE_CHARS) {
      errors['title'] = [`ชื่องานยาวเกิน ${TASK_RULES.MAX_TITLE_CHARS} ตัวอักษร`];
    }

    const description = request.description?.trim() ?? '';
    if (description.length > 0 && description.length < TASK_RULES.MIN_DESCRIPTION_CHARS) {
      errors['description'] = [
        `คำอธิบายต้องมีอย่างน้อย ${TASK_RULES.MIN_DESCRIPTION_CHARS} ตัวอักษร`,
      ];
    }

    const project = this.store.projects.find((p) => p.id === request.projectId);
    if (!project || project.status !== 'active') {
      errors['projectId'] = ['กรุณาเลือกโครงการ'];
    }

    const category = this.store.categories.find((c) => c.id === request.categoryId);
    if (!category || !category.isActive) {
      errors['categoryId'] = ['กรุณาเลือกหมวดหมู่'];
    }

    const minAllowedDate = shiftIsoDate(getTodayIsoDate(), -TASK_RULES.BACKDATE_LIMIT_DAYS);
    if (!request.taskDate) {
      errors['taskDate'] = ['กรุณาระบุวันที่'];
    } else if (request.taskDate < minAllowedDate) {
      errors['taskDate'] = [
        `ไม่สามารถเพิ่ม/แก้ไขงานย้อนหลังเกิน ${TASK_RULES.BACKDATE_LIMIT_DAYS} วันได้`,
      ];
    }

    if (Object.keys(errors).length > 0) {
      return createProblemError(400, 'ข้อมูลไม่ถูกต้อง', 'กรุณาตรวจสอบข้อมูลที่กรอก', errors);
    }

    return this.validateDuration(request.duration, request.taskDate, excludeTaskId, false);
  }

  private validateDuration(
    duration: number | null | undefined,
    taskDate: string,
    excludeTaskId: string | undefined,
    required: boolean,
  ): Observable<never> | null {
    if (duration === null || duration === undefined || Number.isNaN(duration)) {
      if (required) {
        const message = `ต้องระบุเวลาอย่างน้อย ${TASK_RULES.MIN_HOURS_PER_ENTRY} ชั่วโมงต่องาน`;
        return createProblemError(400, 'ข้อมูลไม่ถูกต้อง', message, {
          duration: [message],
        });
      }
      return null;
    }

    if (duration === 0) {
      if (required) {
        const message = `ต้องระบุเวลาอย่างน้อย ${TASK_RULES.MIN_HOURS_PER_ENTRY} ชั่วโมงต่องาน`;
        return createProblemError(400, 'ข้อมูลไม่ถูกต้อง', message, {
          duration: [message],
        });
      }
      return null;
    }

    if (duration < TASK_RULES.MIN_HOURS_PER_ENTRY) {
      const message = `ต้องระบุเวลาอย่างน้อย ${TASK_RULES.MIN_HOURS_PER_ENTRY} ชั่วโมงต่องาน`;
      return createProblemError(400, 'ข้อมูลไม่ถูกต้อง', message, {
        duration: [message],
      });
    }

    const stepHundredths = Math.round(TASK_RULES.HOUR_STEP * 100);
    if (Math.round(duration * 100) % stepHundredths !== 0) {
      const message = `กรุณากรอกชั่วโมงเป็นทวีคูณของ ${TASK_RULES.HOUR_STEP} ชม.`;
      return createProblemError(400, 'ข้อมูลไม่ถูกต้อง', message, {
        duration: [message],
      });
    }

    const existingDailyHours = this.store.getDailyHours(taskDate, excludeTaskId);
    const projectedDailyHours = Math.round((existingDailyHours + duration) * 100) / 100;
    if (projectedDailyHours > TASK_RULES.MAX_DAILY_HOURS_HARD) {
      const message = `รวมเวลาทำงานรายวัน (${projectedDailyHours} ชม.) เกิน ${TASK_RULES.MAX_DAILY_HOURS_HARD} ชั่วโมง ไม่สามารถบันทึกได้`;
      return createProblemError(400, 'ข้อมูลไม่ถูกต้อง', message, {
        duration: [message],
      });
    }

    return null;
  }
}
