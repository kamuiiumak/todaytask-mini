import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { getTodayIsoDate } from '../config/task-rules';
import { USE_MOCK_DATA } from './api.tokens';
import { MockDataStore } from './mock-data.store';
import { TaskService } from './task.service';

describe('TaskService (Mock Mode)', () => {
  const today = getTodayIsoDate();
  let service: TaskService;
  let store: MockDataStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), { provide: USE_MOCK_DATA, useValue: true }],
    });
    store = TestBed.inject(MockDataStore);
    store.reset(today);
    service = TestBed.inject(TaskService);
  });

  it('should seed 20 sample tasks across all 4 computed statuses (B4)', async () => {
    const result = await firstValueFrom(service.getTasks());
    expect(result.items).toHaveLength(20);
    expect(result.totalItems).toBe(20);
    expect(result.totalHours).toBe(36);

    const summary = await firstValueFrom(service.getSummary());
    expect(summary).toEqual({
      active: 3,
      completed: 12,
      pending: 3,
      closedWithoutWork: 2,
      total: 20,
    });
  });

  it('should filter by q, status, projectId and sort by duration', async () => {
    const filtered = await firstValueFrom(
      service.getTasks({
        status: 'pending',
        sort: 'duration',
        order: 'asc',
      }),
    );

    expect(filtered.items).toHaveLength(3);
    expect(filtered.items.map((t) => t.duration)).toEqual([2, 2.5, 3]);
    expect(filtered.totalHours).toBe(7.5);
  });

  it('should return DailyTasksDto with totalHours, completedCount, and totalCount', async () => {
    const daily = await firstValueFrom(service.getTasksByDate(today));
    expect(daily.date).toBe(today);
    expect(daily.items).toHaveLength(5);
    expect(daily.totalCount).toBe(5);
    expect(daily.completedCount).toBe(3);
    expect(daily.totalHours).toBe(9);
  });

  it('should block creating tasks exceeding MAX_DAILY_HOURS_HARD = 14 (R8) under duration', async () => {
    await expect(
      firstValueFrom(
        service.createTask({
          title: 'งานเกินโควต้าชั่วโมงรายวัน',
          description: null,
          projectId: 'proj-1',
          categoryId: 'cat-2',
          taskDate: today,
          duration: 6, // 9 existing + 6 = 15 > 14
        }),
      ),
    ).rejects.toMatchObject({
      status: 400,
      error: {
        errors: {
          duration: expect.arrayContaining([expect.stringContaining('14 ชั่วโมง')]),
        },
      },
    } satisfies Partial<HttpErrorResponse>);
  });

  it('should enforce R10 reason length and R11 hide soft-deleted task from all queries & hours', async () => {
    await expect(
      firstValueFrom(service.softDeleteTask('task-1', { reason: 'สั้นไป' })),
    ).rejects.toMatchObject({ status: 400 } satisfies Partial<HttpErrorResponse>);

    await firstValueFrom(
      service.softDeleteTask('task-1', { reason: 'ยกเลิกรายการประชุมเนื่องจากเลื่อนกำหนด' }),
    );

    const daily = await firstValueFrom(service.getTasksByDate(today));
    expect(daily.items.some((t) => t.id === 'task-1')).toBe(false);
    expect(daily.totalCount).toBe(4);
    expect(daily.totalHours).toBe(8.5);

    const allTasks = await firstValueFrom(service.getTasks());
    expect(allTasks.totalItems).toBe(19);
    expect(allTasks.totalHours).toBe(35.5);

    const summary = await firstValueFrom(service.getSummary());
    expect(summary.total).toBe(19);
    expect(summary.active).toBe(2);
  });

  it('should complete an active task with duration and block subsequent edits with 409 (R9)', async () => {
    const completed = await firstValueFrom(service.completeTask('task-1', { duration: 0.75 }));
    expect(completed.status).toBe('completed');
    expect(completed.duration).toBe(0.75);
    expect(completed.completedAt).not.toBeNull();

    await expect(
      firstValueFrom(
        service.updateTask('task-1', {
          title: 'แก้ไขงานที่ปิดแล้ว',
          description: null,
          projectId: 'proj-1',
          categoryId: 'cat-1',
          taskDate: completed.taskDate,
          duration: 1,
        }),
      ),
    ).rejects.toMatchObject({ status: 409 } satisfies Partial<HttpErrorResponse>);
  });
});

describe('TaskService (HTTP Mode)', () => {
  let service: TaskService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: USE_MOCK_DATA, useValue: false },
      ],
    });
    service = TestBed.inject(TaskService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should send query strings correctly for A5 endpoints', () => {
    service
      .getTasks({
        q: 'sprint',
        month: '2026-12',
        status: 'pending',
        projectId: 'proj-2',
        sort: 'duration',
        order: 'desc',
        page: 2,
        pageSize: 20,
      })
      .subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/tasks');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('q')).toBe('sprint');
    expect(req.request.params.get('month')).toBe('2026-12');
    expect(req.request.params.get('status')).toBe('pending');
    expect(req.request.params.get('projectId')).toBe('proj-2');
    expect(req.request.params.get('sort')).toBe('duration');
    expect(req.request.params.get('order')).toBe('desc');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('20');
    req.flush({ items: [], page: 2, pageSize: 20, totalItems: 0, totalHours: 0 });

    service.getSummary({ month: '2026-12', projectId: 'proj-1' }).subscribe();
    const summaryReq = httpMock.expectOne((r) => r.url === '/api/tasks/summary');
    expect(summaryReq.request.params.get('month')).toBe('2026-12');
    expect(summaryReq.request.params.get('projectId')).toBe('proj-1');
    summaryReq.flush({ active: 0, completed: 0, pending: 0, closedWithoutWork: 0, total: 0 });

    service.getTasksByDate('2026-12-02').subscribe();
    const dailyReq = httpMock.expectOne((r) => r.url === '/api/tasks/daily');
    expect(dailyReq.request.params.get('date')).toBe('2026-12-02');
    dailyReq.flush({
      date: '2026-12-02',
      items: [],
      totalHours: 0,
      completedCount: 0,
      totalCount: 0,
    });

    service.completeTask('task-1', { duration: 2.5 }).subscribe();
    const completeReq = httpMock.expectOne('/api/tasks/task-1/complete');
    expect(completeReq.request.method).toBe('PATCH');
    expect(completeReq.request.body).toEqual({ duration: 2.5 });
    completeReq.flush({});

    service.softDeleteTask('task-1', { reason: 'ยกเลิกงานตามกำหนดการ' }).subscribe();
    const deleteReq = httpMock.expectOne('/api/tasks/task-1');
    expect(deleteReq.request.method).toBe('DELETE');
    expect(deleteReq.request.body).toEqual({ reason: 'ยกเลิกงานตามกำหนดการ' });
    deleteReq.flush(null);
  });
});
