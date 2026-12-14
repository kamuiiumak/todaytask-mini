import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { USE_MOCK_DATA } from '../../core/api/api.tokens';
import { MockDataStore, MockTaskRecord } from '../../core/api/mock-data.store';
import { TaskService } from '../../core/api/task.service';
import { getTodayIsoDate } from '../../core/config/task-rules';
import { DailyTasksDto, TaskDto } from '../../core/models/task.model';
import { CompleteTaskDialogComponent } from './complete-task-dialog/complete-task-dialog.component';
import { DeleteTaskDialogComponent } from './delete-task-dialog/delete-task-dialog.component';
import { TaskFormDialogComponent } from './task-form-dialog/task-form-dialog.component';
import { addDaysIso } from './today-date';
import { TodayPage } from './today.page';

describe('TodayPage', () => {
  const today = getTodayIsoDate();
  let store: MockDataStore;
  let taskService: TaskService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TodayPage],
      providers: [
        provideHttpClient(),
        provideRouter([{ path: 'today', component: TodayPage }]),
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

  async function openToday(url: string) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, TodayPage);
    await settle(harness);
    const routeDebugEl = harness.fixture.debugElement.query(By.directive(TodayPage));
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

  function click(host: HTMLElement, selector: string): void {
    host.querySelector<HTMLButtonElement>(selector)?.click();
  }

  it('should show the Thai Buddhist date and keep ?date= in the URL', async () => {
    const { host, router } = await openToday(`/today?date=${today}`);

    expect(host.querySelector('.date-nav__date')?.textContent).toContain(
      String(Number(today.slice(0, 4)) + 543),
    );
    expect(router.url).toBe(`/today?date=${today}`);
  });

  it('should write today into the URL when ?date= is missing', async () => {
    const { router } = await openToday('/today');
    expect(router.url).toBe(`/today?date=${today}`);
  });

  it('should write today into the URL when ?date= is invalid', async () => {
    const { router } = await openToday('/today?date=2026-02-30');
    expect(router.url).toBe(`/today?date=${today}`);
  });

  it('should allow stepping forward through past days up to today without exceeding today', async () => {
    const { harness, host, router } = await openToday(`/today?date=${today}`);

    const nextBtn = () => host.querySelector<HTMLButtonElement>('.date-nav__next');
    const todayBtn = () => host.querySelector<HTMLButtonElement>('.date-nav__today');

    expect(nextBtn()?.disabled).toBe(true);
    expect(todayBtn()?.disabled).toBe(true);

    click(host, '.date-nav__prev');
    await settle(harness);
    click(host, '.date-nav__prev');
    await settle(harness);
    expect(router.url).toBe(`/today?date=${addDaysIso(today, -2)}`);
    expect(nextBtn()?.disabled).toBe(false);
    expect(todayBtn()?.disabled).toBe(false);

    click(host, '.date-nav__next');
    await settle(harness);
    expect(router.url).toBe(`/today?date=${addDaysIso(today, -1)}`);
    expect(nextBtn()?.disabled).toBe(false);

    click(host, '.date-nav__next');
    await settle(harness);
    expect(router.url).toBe(`/today?date=${today}`);
    expect(nextBtn()?.disabled).toBe(true);

    click(host, '.date-nav__prev');
    await settle(harness);
    expect(router.url).toBe(`/today?date=${addDaysIso(today, -1)}`);

    click(host, '.date-nav__today');
    await settle(harness);
    expect(router.url).toBe(`/today?date=${today}`);

    // หากระบุ ?date= เป็นวันในอนาคต ระบบต้องบังคับกลับมาวันนี้
    await harness.navigateByUrl(`/today?date=${addDaysIso(today, 1)}`, TodayPage);
    await settle(harness);
    expect(router.url).toBe(`/today?date=${today}`);
  });

  it('should load only the tasks of the selected date', async () => {
    const { harness, host } = await openToday(`/today?date=${addDaysIso(today, -1)}`);

    // seed: เมื่อวานมีงาน 1 รายการ (แก้ไขบั๊ก API รายงาน)
    expect(host.querySelectorAll('.task-item')).toHaveLength(1);
    expect(host.textContent).toContain('แก้ไขบั๊ก API รายงาน');

    click(host, '.date-nav__today');
    await settle(harness);
    expect(host.querySelectorAll('.task-item')).toHaveLength(5);
  });

  it('should group tasks by project with color dot and project code', async () => {
    const { host } = await openToday(`/today?date=${today}`);

    const groups = Array.from(host.querySelectorAll<HTMLElement>('.project-group'));
    expect(groups.map((g) => g.getAttribute('data-project'))).toEqual(['BT-HRMS', 'BT-TASK']);
    expect(groups[0].querySelectorAll('.task-item')).toHaveLength(3);
    expect(groups[1].querySelectorAll('.task-item')).toHaveLength(2);

    const dot = groups[0].querySelector<HTMLElement>('.project-group__dot');
    expect(dot?.style.backgroundColor).not.toBe('');
  });

  it('should hide the edit button for closed (completed) tasks (R9)', async () => {
    const { harness, host } = await openToday(`/today?date=${today}`);

    const items = Array.from(host.querySelectorAll<HTMLElement>('.task-item'));
    const doneItem = items.find((item) => item.classList.contains('task-item--done'))!;
    const openItem = items.find((item) => !item.classList.contains('task-item--done'))!;

    doneItem.querySelector<HTMLButtonElement>('.task-item__menu-btn')?.click();
    await settle(harness);
    expect(document.querySelector('.task-item__edit')).toBeNull();
    expect(document.querySelector('.task-item__delete')).not.toBeNull();

    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
    await settle(harness);

    openItem.querySelector<HTMLButtonElement>('.task-item__menu-btn')?.click();
    await settle(harness);
    expect(document.querySelector('.task-item__edit')).not.toBeNull();
  });

  it('should show progress 3/5 (60%) without warning when total hours are exactly 9', async () => {
    const { host } = await openToday(`/today?date=${today}`);

    expect(host.querySelector('.summary__tasks')?.textContent).toContain('ปิดงานแล้ว 3 จากทั้งหมด 5 รายการ');
    expect(host.querySelector('.progress-ring__label')?.textContent?.trim()).toBe('60%');
    expect(host.querySelector('.progress-ring')?.getAttribute('aria-valuenow')).toBe('60');
    expect(host.querySelector('.summary__hours')?.textContent).toContain('9 / 9 ชม.');
    expect(host.querySelector('.progress-ring--warning')).toBeNull();
  });

  it('should turn the progress ring orange when total hours exceed 9 (R7)', async () => {
    const extra: MockTaskRecord = {
      id: 'task-extra',
      title: 'งานเพิ่มเติมเกินโควต้า',
      description: null,
      projectId: 'proj-1',
      categoryId: 'cat-2',
      taskDate: today,
      duration: 1,
      status: 'active',
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    };
    store.tasks = [...store.tasks, extra];

    const { host } = await openToday(`/today?date=${today}`);

    expect(host.querySelector('.progress-ring--warning')).not.toBeNull();
    expect(host.querySelector('.summary--warning')).not.toBeNull();
    expect(host.querySelector('.summary__hours--warning')?.textContent).toContain('10 / 9 ชม.');
  });

  it('should show an empty state when the selected day has no tasks', async () => {
    const { host } = await openToday('/today?date=2020-01-01');

    expect(host.querySelector('app-empty-state')).not.toBeNull();
    expect(host.textContent).toContain('ไม่มีงานในวันที่เลือก');
    expect(host.querySelector('.progress-ring__label')?.textContent?.trim()).toBe('0%');
  });

  it('should show a loading state while tasks are being fetched', async () => {
    const pending$ = new Subject<DailyTasksDto>();
    vi.spyOn(taskService, 'getTasksByDate').mockReturnValue(pending$.asObservable());

    const { host } = await openToday(`/today?date=${today}`);

    expect(host.querySelector('mat-spinner')).not.toBeNull();
    expect(host.textContent).toContain('กำลังโหลดงานประจำวัน...');
  });

  it('should show an error state and recover on retry', async () => {
    vi.spyOn(taskService, 'getTasksByDate').mockReturnValueOnce(
      throwError(() => new Error('API Error')),
    );

    const { harness, host } = await openToday(`/today?date=${today}`);

    expect(host.querySelector('.today-page__error')).not.toBeNull();
    expect(host.textContent).toContain('ไม่สามารถโหลดงานประจำวันได้');

    click(host, '.today-page__error button');
    await settle(harness);

    expect(host.querySelector('.today-page__error')).toBeNull();
    expect(host.querySelectorAll('.task-item')).toHaveLength(5);
  });

  it('should open TaskFormDialogComponent on FAB (+) click and reload when created', async () => {
    const { harness, host, dialog } = await openToday(`/today?date=${today}`);
    const record: MockTaskRecord = {
      id: 'task-created',
      title: 'งานใหม่จาก FAB',
      description: null,
      projectId: 'proj-1',
      categoryId: 'cat-1',
      taskDate: today,
      duration: 1,
      status: 'active',
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    };
    const created: TaskDto = store.enrichTask(record, today);

    const openSpy = vi.spyOn(dialog!, 'open').mockImplementation(() => {
      store.tasks = [record, ...store.tasks];
      return { afterClosed: () => of(created) } as unknown as MatDialogRef<unknown, TaskDto>;
    });

    click(host, '.today-page__fab');
    await settle(harness);

    expect(openSpy).toHaveBeenCalledWith(
      TaskFormDialogComponent,
      expect.objectContaining({
        data: { mode: 'create', defaultDate: today },
      }),
    );
    expect(host.querySelectorAll('.task-item')).toHaveLength(6);
    expect(host.textContent).toContain('งานใหม่จาก FAB');
  });

  it('should open TaskFormDialogComponent in edit mode when clicking edit button', async () => {
    const { harness, host, dialog } = await openToday(`/today?date=${today}`);
    const openSpy = vi.spyOn(dialog!, 'open').mockReturnValue({
      afterClosed: () => of(undefined),
    } as unknown as MatDialogRef<unknown, TaskDto>);

    click(host, '.task-item:not(.task-item--done) .task-item__menu-btn');
    await settle(harness);
    document.querySelector<HTMLButtonElement>('.task-item__edit')?.click();
    await settle(harness);

    expect(openSpy).toHaveBeenCalledWith(
      TaskFormDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({ mode: 'edit', defaultDate: today }),
      }),
    );
  });

  it('should hide leading status icons/checkboxes and complete open tasks with duration > 0 in 1 click', async () => {
    const { harness, host, dialog } = await openToday(`/today?date=${today}`);
    const openSpy = vi.spyOn(dialog!, 'open');

    expect(host.querySelector('input[type="checkbox"]')).toBeNull();
    expect(host.querySelector('.task-item__status-icon')).toBeNull();
    expect(host.querySelector('.task-item--done .task-item__complete-btn')).toBeNull();

    const completeBtn = host.querySelector<HTMLButtonElement>(
      '.task-item:not(.task-item--done) .task-item__complete-btn',
    );
    expect(completeBtn).not.toBeNull();

    completeBtn?.click();
    await settle(harness);

    expect(openSpy).not.toHaveBeenCalled();
    expect(host.querySelector('.summary__tasks')?.textContent).toContain('ปิดงานแล้ว 4 จากทั้งหมด 5 รายการ');
  });

  it('should open CompleteTaskDialogComponent when clicking close on a 0h task and keep menu clean without duplicate close item', async () => {
    store.tasks = store.tasks.map((t) => (t.id === 'task-3' ? { ...t, duration: 0 } : t));
    const { harness, host, dialog } = await openToday(`/today?date=${today}`);
    const openSpy = vi.spyOn(dialog!, 'open').mockReturnValue({
      afterClosed: () => of(undefined),
    } as unknown as MatDialogRef<unknown, TaskDto>);

    // งานที่มี 0 ชม. ต้องเปิด dialog ให้กรอกชั่วโมง
    const zeroHourBtn = Array.from(
      host.querySelectorAll<HTMLButtonElement>('.task-item:not(.task-item--done) .task-item__complete-btn'),
    ).find((btn) => btn.getAttribute('aria-label')?.includes('วางแผน sprint'));
    zeroHourBtn?.click();
    await settle(harness);

    expect(openSpy).toHaveBeenCalledWith(
      CompleteTaskDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({ task: expect.objectContaining({ id: 'task-3', duration: 0 }) }),
      }),
    );

    // เมนู ⋮ ต้องเหลือแค่ แก้ไข/ลบ ไม่มีปุ่มปิดงานซ้ำ
    click(host, '.task-item:not(.task-item--done) .task-item__menu-btn');
    await settle(harness);
    expect(document.querySelector('.task-item__complete')).toBeNull();
    expect(document.querySelector('.task-item__edit')).not.toBeNull();
  });

  it('should open DeleteTaskDialogComponent when clicking delete button and reload when deleted', async () => {
    const { harness, host, dialog } = await openToday(`/today?date=${today}`);
    const openSpy = vi.spyOn(dialog!, 'open').mockImplementation(() => {
      store.tasks = store.tasks.map((t) =>
        t.id === 'task-1'
          ? {
              ...t,
              deletedAt: new Date().toISOString(),
              deleteReason: 'ยกเลิกรายการประชุมเนื่องจากเลื่อนกำหนด',
            }
          : t,
      );
      return { afterClosed: () => of(true) } as unknown as MatDialogRef<unknown, boolean>;
    });
    click(host, '.task-item .task-item__menu-btn');
    await settle(harness);
    document.querySelector<HTMLButtonElement>('.task-item__delete')?.click();
    await settle(harness);

    expect(openSpy).toHaveBeenCalledWith(
      DeleteTaskDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({ task: expect.any(Object) }),
      }),
    );
    expect(host.querySelectorAll('.task-item')).toHaveLength(4);
  });

  it('should strictly separate today and previous day tasks without overlapping', async () => {
    const yesterday = addDaysIso(today, -1);
    const todayTask: TaskDto = {
      id: 'task-only-today',
      title: 'งานเฉพาะวันนี้',
      description: null,
      taskDate: today,
      duration: 2,
      status: 'active',
      completedAt: null,
      project: { id: 'proj-1', code: 'BT-HRMS', name: 'ระบบบริหารงานบุคคล', color: '#28376E' },
      category: { id: 'cat-1', nameTh: 'ประชุม', nameEn: 'Meeting' },
    };
    const leakedPastTask: TaskDto = {
      id: 'task-leaked-yesterday',
      title: 'งานค้างจากวันก่อนที่ห้ามโผล่',
      description: null,
      taskDate: yesterday,
      duration: 3,
      status: 'pending',
      completedAt: null,
      project: { id: 'proj-1', code: 'BT-HRMS', name: 'ระบบบริหารงานบุคคล', color: '#28376E' },
      category: { id: 'cat-1', nameTh: 'ประชุม', nameEn: 'Meeting' },
    };

    const getDailySpy = vi.spyOn(taskService, 'getTasksByDate').mockReturnValueOnce(
      of({
        date: today,
        items: [todayTask, leakedPastTask],
        totalHours: 5,
        completedCount: 0,
        totalCount: 2,
      }),
    );

    const { harness, host } = await openToday(`/today?date=${today}`);
    expect(host.querySelectorAll('.task-item')).toHaveLength(1);
    expect(host.textContent).toContain('งานเฉพาะวันนี้');
    expect(host.textContent).not.toContain('งานค้างจากวันก่อนที่ห้ามโผล่');
    expect(host.querySelector('.summary__hours')?.textContent).toContain('2 / 9 ชม.');

    getDailySpy.mockRestore();

    click(host, '.date-nav__prev');
    await settle(harness);
    expect(host.querySelectorAll('.task-item')).toHaveLength(1);
    expect(host.textContent).toContain('แก้ไขบั๊ก API รายงาน');
    expect(host.textContent).not.toContain('Daily Standup');
  });

  it('should show Thai ProblemDetails on 1-click completion errors and open dialog only on 400', async () => {
    const { harness, host, dialog, snackBar } = await openToday(`/today?date=${today}`);
    const openDialogSpy = vi.spyOn(dialog!, 'open').mockReturnValue({
      afterClosed: () => of(undefined),
    } as unknown as MatDialogRef<unknown, TaskDto>);
    const getDailySpy = vi.spyOn(taskService, 'getTasksByDate');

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

    click(host, '.task-item:not(.task-item--done) .task-item__complete-btn');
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
    expect(getDailySpy).toHaveBeenCalledTimes(1);

    // 400 validation error -> show Thai message and open dialog to fix hours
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

    click(host, '.task-item:not(.task-item--done) .task-item__complete-btn');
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
