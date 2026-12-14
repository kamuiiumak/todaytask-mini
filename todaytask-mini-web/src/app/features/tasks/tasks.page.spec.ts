import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { USE_MOCK_DATA } from '../../core/api/api.tokens';
import { MockDataStore } from '../../core/api/mock-data.store';
import { TaskService } from '../../core/api/task.service';
import { getTodayIsoDate } from '../../core/config/task-rules';
import { PagedResult } from '../../core/models/common.model';
import { TaskDto } from '../../core/models/task.model';
import { CompleteTaskDialogComponent } from '../today/complete-task-dialog/complete-task-dialog.component';
import { formatThaiShortDate } from './tasks-format';
import { TasksPage } from './tasks.page';

describe('TasksPage', () => {
  const today = getTodayIsoDate();
  let store: MockDataStore;
  let taskService: TaskService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TasksPage],
      providers: [
        provideHttpClient(),
        provideRouter([{ path: 'tasks', component: TasksPage }]),
        { provide: USE_MOCK_DATA, useValue: true },
      ],
    }).compileComponents();

    store = TestBed.inject(MockDataStore);
    store.reset(today);
    taskService = TestBed.inject(TaskService);
  });

  async function settle(harness: RouterTestingHarness): Promise<void> {
    for (let i = 0; i < 3; i++) {
      harness.detectChanges();
      await harness.fixture.whenStable();
    }
    harness.detectChanges();
  }

  async function openTasks(url: string) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, TasksPage);
    await settle(harness);
    const routeDebugEl = harness.fixture.debugElement.query(By.directive(TasksPage));
    const snackBar = routeDebugEl?.injector.get(MatSnackBar);
    if (snackBar) {
      vi.spyOn(snackBar, 'open').mockReturnValue({} as never);
    }
    return {
      harness,
      host: harness.routeNativeElement as HTMLElement,
      router: TestBed.inject(Router),
      dialog: routeDebugEl?.injector.get(MatDialog),
      snackBar,
    };
  }

  it('should render 4 summary cards, table rows with Buddhist short date, and totalHours footer', async () => {
    const { host } = await openTasks('/tasks');

    const cardCount = (status: string) =>
      host
        .querySelector(`.summary-card[data-status="${status}"] .summary-card__count`)
        ?.textContent?.trim();

    expect(cardCount('active')).toBe('3');
    expect(cardCount('completed')).toBe('12');
    expect(cardCount('pending')).toBe('3');
    expect(cardCount('closed_without_work')).toBe('2');

    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(20);
    expect(host.textContent).toContain(formatThaiShortDate(store.tasks[0].taskDate));
    expect(host.querySelector('.tasks-page__total-hours')?.textContent).toContain('36 ชม.');
  });

  it('should filter by status and sync query string when clicking summary cards', async () => {
    const { harness, host, router } = await openTasks('/tasks');

    const pendingCard = host.querySelector<HTMLButtonElement>(
      '.summary-card[data-status="pending"]',
    );
    pendingCard?.click();
    await settle(harness);

    expect(router.url).toBe('/tasks?status=pending');
    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(3);
    expect(host.querySelector('.tasks-page__total-hours')?.textContent).toContain('7.5 ชม.');

    // กดการ์ดเดิมซ้ำเพื่อยกเลิกตัวกรองสถานะ
    pendingCard?.click();
    await settle(harness);

    expect(router.url).toBe('/tasks');
    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(20);
  });

  it('should debounce search input by 300ms and sync q query string', async () => {
    const { harness, host, router } = await openTasks('/tasks');

    vi.useFakeTimers();
    try {
      const searchInput = host.querySelector<HTMLInputElement>('.filter-bar__search input')!;
      searchInput.value = 'sprint';
      searchInput.dispatchEvent(new Event('input'));
      harness.detectChanges();

      await vi.advanceTimersByTimeAsync(200);
      expect(router.url).toBe('/tasks');

      await vi.advanceTimersByTimeAsync(100);
    } finally {
      vi.useRealTimers();
    }
    await settle(harness);

    expect(router.url).toBe('/tasks?q=sprint');
    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(1);
    expect(host.textContent).toContain('วางแผน sprint');
  });

  it('should restore filters/sort from URL and update sort/order on mat-sort header click', async () => {
    const { harness, host, router } = await openTasks(
      '/tasks?status=pending&sort=duration&order=asc',
    );

    const rows = Array.from(host.querySelectorAll('tr[mat-row]'));
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('2 ชม.');
    expect(rows[1].textContent).toContain('2.5 ชม.');
    expect(rows[2].textContent).toContain('3 ชม.');

    const durationHeader = host.querySelector<HTMLElement>('th[mat-sort-header="duration"]');
    durationHeader?.click();
    await settle(harness);

    expect(router.url).toContain('sort=duration');
    expect(router.url).toContain('order=desc');

    const reordered = Array.from(host.querySelectorAll('tr[mat-row]'));
    expect(reordered[0].textContent).toContain('3 ชม.');
    expect(reordered[2].textContent).toContain('2 ชม.');
  });

  it('should paginate 20 rows per page (server-side) and keep full filtered totalHours', async () => {
    store.tasks = Array.from({ length: 25 }, (_, i) => ({
      id: `task-p-${i + 1}`,
      title: `งานทดสอบหน้า ${i + 1}`,
      description: null,
      projectId: 'proj-1',
      categoryId: 'cat-2',
      taskDate: today,
      duration: 1,
      status: 'active' as const,
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    }));

    const { harness, host, router } = await openTasks('/tasks');

    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(20);
    expect(host.querySelector('.tasks-page__total-hours')?.textContent).toContain('25 ชม.');

    const nextPageBtn = host.querySelector<HTMLButtonElement>(
      'button.mat-mdc-paginator-navigation-next',
    );
    nextPageBtn?.click();
    await settle(harness);

    expect(router.url).toBe('/tasks?page=2');
    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(5);
    expect(host.querySelector('.tasks-page__total-hours')?.textContent).toContain('25 ชม.');
  });

  it('should show loading state and empty state with clear-filters button', async () => {
    const pending$ = new Subject<PagedResult<TaskDto>>();
    vi.spyOn(taskService, 'getTasks').mockReturnValueOnce(pending$.asObservable());

    const { harness, host } = await openTasks('/tasks?q=ไม่พบข้อมูล');
    expect(host.querySelector('mat-spinner')).not.toBeNull();
    expect(host.textContent).toContain('กำลังโหลดรายการงาน...');

    pending$.next({ items: [], page: 1, pageSize: 20, totalItems: 0, totalHours: 0 });
    pending$.complete();
    await settle(harness);

    expect(host.querySelector('app-empty-state')).not.toBeNull();
    expect(host.textContent).toContain('ไม่พบงานที่ตรงกับตัวกรอง');
    expect(host.textContent).toContain('ล้างตัวกรอง');
  });

  it('should show error state and recover on retry', async () => {
    vi.spyOn(taskService, 'getTasks').mockReturnValueOnce(throwError(() => new Error('API Error')));

    const { harness, host } = await openTasks('/tasks');
    expect(host.querySelector('.tasks-page__error')).not.toBeNull();
    expect(host.textContent).toContain('ไม่สามารถโหลดรายการงานได้');

    host.querySelector<HTMLButtonElement>('.tasks-page__error button')?.click();
    await settle(harness);

    expect(host.querySelector('.tasks-page__error')).toBeNull();
    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(20);
  });

  it('should close pending tasks with duration > 0 in 1 click, open dialog for 0h tasks, and hide button when closed', async () => {
    const pendingTasks = store.activeTaskRecords
      .map((t) => store.enrichTask(t, today))
      .filter((t) => t.status === 'pending');
    const firstPending = pendingTasks[0];
    const zeroPending = pendingTasks[1];
    store.tasks = store.tasks.map((t) => (t.id === zeroPending.id ? { ...t, duration: 0 } : t));

    const { harness, host, dialog } = await openTasks('/tasks?status=pending');

    expect(host.querySelectorAll<HTMLButtonElement>('.tasks-page__complete-btn')).toHaveLength(3);

    const openSpy = vi.spyOn(dialog!, 'open').mockReturnValue({
      afterClosed: () => of(undefined),
    } as unknown as MatDialogRef<unknown, TaskDto>);

    // งานที่มีชั่วโมงอยู่แล้ว (> 0) ปิดงานจบใน 1 คลิกโดยไม่เปิด dialog
    const firstBtn = Array.from(
      host.querySelectorAll<HTMLButtonElement>('.tasks-page__complete-btn'),
    ).find((btn) => btn.getAttribute('aria-label')?.includes(firstPending.title));
    firstBtn?.click();
    await settle(harness);

    expect(openSpy).not.toHaveBeenCalled();
    expect(host.querySelectorAll('.tasks-page__complete-btn')).toHaveLength(2);
    expect(
      host.querySelector('.summary-card[data-status="pending"] .summary-card__count')?.textContent?.trim(),
    ).toBe('2');

    // งานที่ชั่วโมงเป็น 0 ต้องเปิด dialog ให้กรอก
    const zeroBtn = Array.from(
      host.querySelectorAll<HTMLButtonElement>('.tasks-page__complete-btn'),
    ).find((btn) => btn.getAttribute('aria-label')?.includes(zeroPending.title));
    zeroBtn?.click();
    await settle(harness);
    expect(openSpy).toHaveBeenCalledWith(
      CompleteTaskDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({
          task: expect.objectContaining({ id: zeroPending.id, duration: 0 }),
        }),
      }),
    );

    // งานที่ปิดแล้วต้องไม่แสดงปุ่มปิดงาน
    host.querySelector<HTMLButtonElement>('.summary-card[data-status="completed"]')?.click();
    await settle(harness);
    expect(host.querySelectorAll('.tasks-page__complete-btn')).toHaveLength(0);
  });

  it('should show Thai ProblemDetails on 1-click completion errors and open dialog only on 400', async () => {
    const { harness, host, dialog, snackBar } = await openTasks('/tasks?status=pending');
    const openDialogSpy = vi.spyOn(dialog!, 'open').mockReturnValue({
      afterClosed: () => of(undefined),
    } as unknown as MatDialogRef<unknown, TaskDto>);
    const getTasksSpy = vi.spyOn(taskService, 'getTasks');

    const completeSpy = vi.spyOn(taskService, 'completeTask').mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            statusText: 'Conflict',
            error: {
              status: 409,
              title: 'ข้อมูลขัดแย้งกับเงื่อนไขระบบ',
              detail: 'งานนี้ปิดแล้ว ไม่สามารถดำเนินการซ้ำได้',
            },
          }),
      ),
    );

    host.querySelector<HTMLButtonElement>('.tasks-page__complete-btn')?.click();
    await settle(harness);

    expect(completeSpy).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ duration: expect.any(Number) }),
      { skipErrorSnackbar: true },
    );
    expect(snackBar?.open).toHaveBeenCalledWith(
      'งานนี้ปิดแล้ว ไม่สามารถดำเนินการซ้ำได้',
      'ปิด',
      { duration: 4000 },
    );
    expect(openDialogSpy).not.toHaveBeenCalled();
    expect(getTasksSpy).toHaveBeenCalledTimes(1);

    completeSpy.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            statusText: 'Bad Request',
            error: {
              status: 400,
              title: 'ข้อมูลไม่ถูกต้อง',
              detail: 'รวมเวลาทำงานรายวันเกิน 14 ชั่วโมง',
            },
          }),
      ),
    );

    host.querySelector<HTMLButtonElement>('.tasks-page__complete-btn')?.click();
    await settle(harness);

    expect(snackBar?.open).toHaveBeenCalledWith(
      'รวมเวลาทำงานรายวันเกิน 14 ชั่วโมง',
      'ปิด',
      { duration: 4000 },
    );
    expect(openDialogSpy).toHaveBeenCalledWith(
      CompleteTaskDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({ task: expect.any(Object) }),
      }),
    );
  });
});
