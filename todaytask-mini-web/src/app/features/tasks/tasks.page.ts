import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  forkJoin,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { ProjectService } from '../../core/api/project.service';
import { TaskService } from '../../core/api/task.service';
import { I18nService, TranslatePipe, TranslationKey } from '../../core/i18n';
import {
  getHttpErrorStatus,
  resolveProblemMessage,
} from '../../core/interceptors/problem-details.interceptor';
import {
  getTodayIsoDate,
  TASK_RULES,
  TASK_STATUS_META_MAP,
  TaskStatusMeta,
} from '../../core/config/task-rules';
import { PagedResult } from '../../core/models/common.model';
import { ProjectDto } from '../../core/models/project.model';
import { TaskDto, TaskStatus, TaskSummaryDto } from '../../core/models/task.model';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import { StatusBadgeComponent } from '../../shared/status-badge/status-badge.component';
import {
  CompleteTaskDialogComponent,
  CompleteTaskDialogData,
} from '../today/complete-task-dialog/complete-task-dialog.component';
import { isTaskClosed } from '../today/today-view';
import {
  buildMonthOptions,
  hasActiveFilters,
  parseTasksQuery,
} from './tasks-format';

interface SummaryCard {
  readonly status: TaskStatus;
  readonly label: string;
  readonly count: number;
  readonly tone: TaskStatusMeta['tone'];
}

interface TasksViewState {
  readonly status: 'loading' | 'ready' | 'error';
  readonly result: PagedResult<TaskDto>;
  readonly summary: TaskSummaryDto;
}

const EMPTY_RESULT: PagedResult<TaskDto> = {
  items: [],
  page: 1,
  pageSize: TASK_RULES.DEFAULT_PAGE_SIZE,
  totalItems: 0,
  totalHours: 0,
};

const EMPTY_SUMMARY: TaskSummaryDto = {
  active: 0,
  completed: 0,
  pending: 0,
  closedWithoutWork: 0,
  total: 0,
};

@Component({
  selector: 'app-tasks-page',
  standalone: true,
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSnackBarModule,
    MatSortModule,
    MatTableModule,
    MatTooltipModule,
    EmptyStateComponent,
    StatusBadgeComponent,
    TranslatePipe,
  ],
  templateUrl: './tasks.page.html',
  styleUrl: './tasks.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TasksPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly taskService = inject(TaskService);
  private readonly projectService = inject(ProjectService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly i18n = inject(I18nService);

  protected readonly pageSize = TASK_RULES.DEFAULT_PAGE_SIZE;
  protected readonly displayedColumns: readonly string[] = [
    'taskDate',
    'title',
    'project',
    'category',
    'duration',
    'status',
    'actions',
  ];

  protected readonly statusOptions = computed<readonly TaskStatusMeta[]>(() => [
    { ...TASK_STATUS_META_MAP.active, label: this.i18n.t('status.active') },
    { ...TASK_STATUS_META_MAP.completed, label: this.i18n.t('status.completed') },
    { ...TASK_STATUS_META_MAP.pending, label: this.i18n.t('status.pending') },
    {
      ...TASK_STATUS_META_MAP.closed_without_work,
      label: this.i18n.t('status.closed_without_work'),
    },
  ]);

  protected readonly searchControl = new FormControl('', { nonNullable: true });
  private readonly reloadTick = signal(0);
  private readonly lastSummary = signal<TaskSummaryDto>(EMPTY_SUMMARY);
  private readonly completingIds = signal<ReadonlySet<string>>(new Set());

  protected readonly filters = toSignal(
    this.route.queryParamMap.pipe(map((params) => parseTasksQuery(params))),
    { initialValue: parseTasksQuery(this.route.snapshot.queryParamMap) },
  );

  protected readonly hasFilters = computed(() => hasActiveFilters(this.filters()));

  protected readonly monthOptions = computed(() =>
    buildMonthOptions(getTodayIsoDate(), this.filters().month).map((option) => ({
      value: option.value,
      label: this.i18n.formatMonth(option.value),
    })),
  );

  protected readonly projects = toSignal(
    this.projectService.getProjects().pipe(catchError(() => of([] as ProjectDto[]))),
    { initialValue: [] as ProjectDto[] },
  );

  private readonly view = toSignal(
    toObservable(
      computed(() => ({ filters: this.filters(), tick: this.reloadTick() })),
    ).pipe(
      switchMap(({ filters }) =>
        forkJoin({
          result: this.taskService.getTasks({
            q: filters.q || undefined,
            month: filters.month || undefined,
            status: filters.status || undefined,
            projectId: filters.projectId || undefined,
            sort: filters.sort,
            order: filters.order,
            page: filters.page,
            pageSize: TASK_RULES.DEFAULT_PAGE_SIZE,
          }),
          summary: this.taskService.getSummary({
            q: filters.q || undefined,
            month: filters.month || undefined,
            projectId: filters.projectId || undefined,
          }),
        }).pipe(
          tap(({ summary }) => this.lastSummary.set(summary)),
          map(({ result, summary }): TasksViewState => ({ status: 'ready', result, summary })),
          catchError(() =>
            of<TasksViewState>({
              status: 'error',
              result: EMPTY_RESULT,
              summary: this.lastSummary(),
            }),
          ),
          startWith<TasksViewState>({
            status: 'loading',
            result: EMPTY_RESULT,
            summary: this.lastSummary(),
          }),
        ),
      ),
    ),
    {
      initialValue: {
        status: 'loading',
        result: EMPTY_RESULT,
        summary: EMPTY_SUMMARY,
      } as TasksViewState,
    },
  );

  protected readonly viewStatus = computed(() => this.view().status);
  protected readonly items = computed(() => this.view().result.items);
  protected readonly totalItems = computed(() => this.view().result.totalItems);
  protected readonly totalHours = computed(() => this.view().result.totalHours);

  protected readonly summaryCards = computed<readonly SummaryCard[]>(() => {
    const s = this.view().status === 'ready' ? this.view().summary : this.lastSummary();
    return [
      {
        status: 'active',
        label: this.i18n.t('status.active' as TranslationKey),
        count: s.active,
        tone: TASK_STATUS_META_MAP.active.tone,
      },
      {
        status: 'completed',
        label: this.i18n.t('status.completed' as TranslationKey),
        count: s.completed,
        tone: TASK_STATUS_META_MAP.completed.tone,
      },
      {
        status: 'pending',
        label: this.i18n.t('status.pending' as TranslationKey),
        count: s.pending,
        tone: TASK_STATUS_META_MAP.pending.tone,
      },
      {
        status: 'closed_without_work',
        label: this.i18n.t('status.closed_without_work' as TranslationKey),
        count: s.closedWithoutWork,
        tone: TASK_STATUS_META_MAP.closed_without_work.tone,
      },
    ];
  });

  constructor() {
    // ซิงก์ค่า ?q= จาก URL กลับเข้า input เมื่อกดย้อนกลับ/แชร์ลิงก์/ล้างตัวกรอง
    effect(() => {
      const urlQ = this.filters().q;
      if (this.searchControl.value.trim() !== urlQ) {
        this.searchControl.setValue(urlQ, { emitEvent: false });
      }
    });

    this.searchControl.valueChanges
      .pipe(
        map((value) => value.trim()),
        debounceTime(TASK_RULES.SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((q) => {
        if (q !== this.filters().q) {
          void this.updateQuery({ q: q || null, page: null });
        }
      });
  }

  protected formatDate(isoDate: string): string {
    return this.i18n.formatShortDate(isoDate);
  }

  protected onCardClick(status: TaskStatus): void {
    const nextStatus = this.filters().status === status ? null : status;
    void this.updateQuery({ status: nextStatus, page: null });
  }

  protected onMonthChange(month: string): void {
    void this.updateQuery({ month: month || null, page: null });
  }

  protected onStatusChange(status: TaskStatus | ''): void {
    void this.updateQuery({ status: status || null, page: null });
  }

  protected onProjectChange(projectId: string): void {
    void this.updateQuery({ projectId: projectId || null, page: null });
  }

  protected onSortChange(sort: Sort): void {
    if (!sort.direction) {
      void this.updateQuery({ sort: null, order: null, page: null });
      return;
    }

    if (sort.active === 'taskDate' || sort.active === 'duration') {
      void this.updateQuery({
        sort: sort.active,
        order: sort.direction,
        page: null,
      });
    }
  }

  protected onPageChange(event: PageEvent): void {
    const nextPage = event.pageIndex + 1;
    void this.updateQuery({ page: nextPage > 1 ? nextPage : null });
  }

  protected clearSearch(): void {
    this.searchControl.setValue('');
  }

  protected clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    void this.updateQuery({
      q: null,
      month: null,
      status: null,
      projectId: null,
      page: null,
    });
  }

  protected reload(): void {
    this.reloadTick.update((tick) => tick + 1);
  }

  protected canComplete(task: TaskDto): boolean {
    return !isTaskClosed(task);
  }

  protected isCompleting(taskId: string): boolean {
    return this.completingIds().has(taskId);
  }

  protected onCompleteTask(task: TaskDto): void {
    if (isTaskClosed(task) || this.isCompleting(task.id)) {
      return;
    }

    if (task.duration >= TASK_RULES.MIN_HOURS_PER_ENTRY) {
      this.setCompleting(task.id, true);
      this.taskService
        .completeTask(task.id, { duration: task.duration }, { skipErrorSnackbar: true })
        .subscribe({
          next: (completed) => {
            this.setCompleting(task.id, false);
            this.snackBar.open(
              `ปิดงาน "${completed.title}" (${completed.duration} ชม.) เรียบร้อยแล้ว`,
              'ปิด',
              { duration: 3000 },
            );
            this.reload();
          },
          error: (err: unknown) => {
            this.setCompleting(task.id, false);
            const message = resolveProblemMessage(
              err,
              'ไม่สามารถปิดงานได้ กรุณาลองใหม่อีกครั้ง',
            );
            this.snackBar.open(message, 'ปิด', { duration: 4000 });

            const status = getHttpErrorStatus(err);
            if (status === 400) {
              this.openCompleteDialog(task);
            } else if (status === 404 || status === 409) {
              this.reload();
            }
          },
        });
      return;
    }

    this.openCompleteDialog(task);
  }

  private openCompleteDialog(task: TaskDto): void {
    const ref = this.dialog.open<CompleteTaskDialogComponent, CompleteTaskDialogData, TaskDto>(
      CompleteTaskDialogComponent,
      {
        width: '420px',
        maxWidth: '95vw',
        data: { task },
      },
    );

    ref.afterClosed().subscribe((completed) => {
      if (completed) {
        this.snackBar.open(`ปิดงาน "${completed.title}" เรียบร้อยแล้ว`, 'ปิด', {
          duration: 3000,
        });
        this.reload();
      }
    });
  }

  private setCompleting(taskId: string, active: boolean): void {
    this.completingIds.update((current) => {
      const next = new Set(current);
      if (active) {
        next.add(taskId);
      } else {
        next.delete(taskId);
      }
      return next;
    });
  }

  private updateQuery(
    patch: Partial<
      Record<'q' | 'month' | 'status' | 'projectId' | 'sort' | 'order' | 'page', string | number | null>
    >,
  ): Promise<boolean> {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams: patch,
      queryParamsHandling: 'merge',
    });
  }
}
