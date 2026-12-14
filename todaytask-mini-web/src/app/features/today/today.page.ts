import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { TaskService } from '../../core/api/task.service';
import { I18nService, TranslatePipe } from '../../core/i18n';
import {
  getHttpErrorStatus,
  resolveProblemMessage,
} from '../../core/interceptors/problem-details.interceptor';
import { getTodayIsoDate, TASK_RULES } from '../../core/config/task-rules';
import { DailyTasksDto, TaskDto } from '../../core/models/task.model';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import { StatusBadgeComponent } from '../../shared/status-badge/status-badge.component';
import {
  CompleteTaskDialogComponent,
  CompleteTaskDialogData,
} from './complete-task-dialog/complete-task-dialog.component';
import {
  DeleteTaskDialogComponent,
  DeleteTaskDialogData,
} from './delete-task-dialog/delete-task-dialog.component';
import {
  TaskFormDialogComponent,
  TaskFormDialogData,
} from './task-form-dialog/task-form-dialog.component';
import { addDaysIso, isValidIsoDate } from './today-date';
import { groupTasksByProject, isTaskClosed, summarizeDaily } from './today-view';

interface TodayViewState {
  readonly status: 'loading' | 'ready' | 'error';
  readonly daily: DailyTasksDto;
}

const EMPTY_DAILY: DailyTasksDto = {
  date: '',
  items: [],
  totalHours: 0,
  completedCount: 0,
  totalCount: 0,
};

/** รัศมีวงกลม progress (หน่วยตาม viewBox 120x120) */
const RING_RADIUS = 52;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

@Component({
  selector: 'app-today-page',
  standalone: true,
  imports: [
    DecimalPipe,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTooltipModule,
    EmptyStateComponent,
    StatusBadgeComponent,
    TranslatePipe,
  ],
  templateUrl: './today.page.html',
  styleUrl: './today.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TodayPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly taskService = inject(TaskService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly i18n = inject(I18nService);

  protected readonly softLimit = TASK_RULES.MAX_DAILY_HOURS_SOFT;
  protected readonly ringCircumference = RING_CIRCUMFERENCE;
  protected readonly ringRadius = RING_RADIUS;

  private readonly todayIso = signal(getTodayIsoDate());
  private readonly reloadTick = signal(0);
  private readonly completingIds = signal<ReadonlySet<string>>(new Set());

  /** ค่า ?date= ดิบจาก query string (ซิงก์กับ URL ตลอดเวลา) */
  private readonly queryDate = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('date'))),
    { initialValue: this.route.snapshot.queryParamMap.get('date') },
  );

  /** วันที่ที่ใช้งานจริง: แสดงเฉพาะวันนี้หรือวันก่อนหน้า (ถ้า ?date= ไม่มี/ผิดรูปแบบ/เป็นวันอนาคต ให้ใช้วันนี้) */
  protected readonly selectedDate = computed(() => {
    const raw = this.queryDate();
    const today = this.todayIso();
    return isValidIsoDate(raw) && raw <= today ? raw : today;
  });

  protected readonly isToday = computed(() => this.selectedDate() === this.todayIso());
  protected readonly displayDate = computed(() => this.i18n.formatLongDate(this.selectedDate()));

  private readonly view = toSignal(
    toObservable(
      computed(() => ({ date: this.selectedDate(), tick: this.reloadTick() })),
    ).pipe(
      switchMap(({ date }) =>
        this.taskService.getTasksByDate(date).pipe(
          map((daily): TodayViewState => ({ status: 'ready', daily })),
          catchError(() => of<TodayViewState>({ status: 'error', daily: EMPTY_DAILY })),
          startWith<TodayViewState>({ status: 'loading', daily: EMPTY_DAILY }),
        ),
      ),
    ),
    { initialValue: { status: 'loading', daily: EMPTY_DAILY } as TodayViewState },
  );

  protected readonly status = computed(() => this.view().status);
  private readonly dailyTasks = computed<DailyTasksDto>(() => {
    const selected = this.selectedDate();
    const daily = this.view().daily;
    const items = daily.items.filter((task) => task.taskDate === selected);
    const totalHours = Math.round(items.reduce((sum, task) => sum + task.duration, 0) * 100) / 100;
    const completedCount = items.filter((task) => isTaskClosed(task)).length;
    return {
      date: selected,
      items,
      totalHours,
      completedCount,
      totalCount: items.length,
    };
  });
  protected readonly groups = computed(() => groupTasksByProject(this.dailyTasks().items));
  protected readonly summary = computed(() => summarizeDaily(this.dailyTasks()));
  protected readonly ringOffset = computed(
    () => RING_CIRCUMFERENCE * (1 - this.summary().percent / 100),
  );

  constructor() {
    // ถ้า ?date= หาย ผิดรูปแบบ หรือเป็นวันในอนาคต ให้เขียนวันนี้กลับลง URL (replaceUrl ไม่เพิ่มประวัติย้อนกลับ)
    effect(() => {
      const raw = this.queryDate();
      const today = this.todayIso();
      if (!isValidIsoDate(raw) || raw > today) {
        void this.navigateToDate(today, true);
      }
    });
  }

  protected goToPreviousDay(): void {
    void this.navigateToDate(addDaysIso(this.selectedDate(), -1));
  }

  protected goToNextDay(): void {
    const nextDate = addDaysIso(this.selectedDate(), 1);
    if (nextDate <= this.todayIso()) {
      void this.navigateToDate(nextDate);
    }
  }

  protected goToToday(): void {
    void this.navigateToDate(this.todayIso());
  }

  protected reload(): void {
    this.reloadTick.update((tick) => tick + 1);
  }

  /** R9: งานที่ปิดแล้วต้องซ่อนปุ่มแก้ไข */
  protected canEdit(task: TaskDto): boolean {
    return !isTaskClosed(task);
  }

  protected isCompleting(taskId: string): boolean {
    return this.completingIds().has(taskId);
  }

  protected openCreateDialog(): void {
    const ref = this.dialog.open<TaskFormDialogComponent, TaskFormDialogData, TaskDto>(
      TaskFormDialogComponent,
      {
        width: '560px',
        maxWidth: '95vw',
        data: { mode: 'create', defaultDate: this.selectedDate() },
      },
    );

    ref.afterClosed().subscribe((created) => {
      if (created) {
        this.snackBar.open(`เพิ่มงาน "${created.title}" เรียบร้อยแล้ว`, 'ปิด', { duration: 3000 });
        if (created.taskDate !== this.selectedDate() && created.taskDate <= this.todayIso()) {
          void this.navigateToDate(created.taskDate);
        } else {
          this.reload();
        }
      }
    });
  }

  protected onEditTask(task: TaskDto): void {
    if (!this.canEdit(task)) {
      return;
    }

    const ref = this.dialog.open<TaskFormDialogComponent, TaskFormDialogData, TaskDto>(
      TaskFormDialogComponent,
      {
        width: '560px',
        maxWidth: '95vw',
        data: { mode: 'edit', defaultDate: this.selectedDate(), task },
      },
    );

    ref.afterClosed().subscribe((updated) => {
      if (updated) {
        this.snackBar.open(`แก้ไขงาน "${updated.title}" เรียบร้อยแล้ว`, 'ปิด', { duration: 3000 });
        if (updated.taskDate !== this.selectedDate() && updated.taskDate <= this.todayIso()) {
          void this.navigateToDate(updated.taskDate);
        } else {
          this.reload();
        }
      }
    });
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
    if (isTaskClosed(task)) {
      return;
    }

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

  protected onDeleteTask(task: TaskDto): void {
    const ref = this.dialog.open<DeleteTaskDialogComponent, DeleteTaskDialogData, boolean>(
      DeleteTaskDialogComponent,
      {
        width: '460px',
        maxWidth: '95vw',
        data: { task },
      },
    );

    ref.afterClosed().subscribe((deleted) => {
      if (deleted) {
        this.snackBar.open(`ลบงาน "${task.title}" เรียบร้อยแล้ว`, 'ปิด', { duration: 3000 });
        this.reload();
      }
    });
  }

  private navigateToDate(date: string, replaceUrl = false): Promise<boolean> {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { date },
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }
}
