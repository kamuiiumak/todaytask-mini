import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { catchError, forkJoin, map, of, startWith, Subscription, switchMap } from 'rxjs';
import { CategoryService } from '../../../core/api/category.service';
import { ProjectService } from '../../../core/api/project.service';
import { TaskService } from '../../../core/api/task.service';
import { TASK_RULES } from '../../../core/config/task-rules';
import { I18nService, TranslatePipe } from '../../../core/i18n';
import { CategoryDto } from '../../../core/models/category.model';
import { ProjectDto } from '../../../core/models/project.model';
import {
  CreateTaskRequest,
  TaskDto,
  UpdateTaskRequest,
} from '../../../core/models/task.model';
import {
  applyProblemErrors,
  clearServerErrors,
  earliestAllowedDate,
  fromIsoDate,
  hoursStep,
  notBeforeDate,
  optionalMinLength,
  toIsoDate,
  trimmedRequired,
} from '../../../shared/forms/form-utils';

export interface TaskFormDialogData {
  mode: 'create' | 'edit';
  /** วันที่เริ่มต้นรูปแบบ yyyy-MM-dd (ค่าเดียวกับวันที่เลือกอยู่บนหน้า /today) */
  defaultDate: string;
  task?: TaskDto;
}

@Component({
  selector: 'app-task-form-dialog',
  standalone: true,
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslatePipe,
  ],
  providers: [
    provideNativeDateAdapter(),
    { provide: MAT_DATE_LOCALE, useValue: 'th-TH' },
  ],
  templateUrl: './task-form-dialog.component.html',
  styleUrl: './task-form-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskFormDialogComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly taskService = inject(TaskService);
  private readonly projectService = inject(ProjectService);
  private readonly categoryService = inject(CategoryService);
  private readonly dialogRef = inject(MatDialogRef<TaskFormDialogComponent, TaskDto | undefined>);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  private optionsSub?: Subscription;

  protected readonly data = inject<TaskFormDialogData>(MAT_DIALOG_DATA);
  protected readonly isEdit = this.data.mode === 'edit';
  protected readonly rules = TASK_RULES;
  protected readonly minDate = earliestAllowedDate(TASK_RULES.BACKDATE_LIMIT_DAYS);

  protected readonly projects = signal<readonly ProjectDto[]>([]);
  protected readonly categories = signal<readonly CategoryDto[]>([]);
  protected readonly loadingOptions = signal(true);
  protected readonly optionsError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly submitError = signal<string | null>(null);

  readonly form = this.fb.group({
    title: this.fb.control(this.data.task?.title ?? '', {
      validators: [trimmedRequired, Validators.maxLength(TASK_RULES.MAX_TITLE_CHARS)],
    }),
    projectId: this.fb.control(this.data.task?.project.id ?? '', {
      validators: [Validators.required],
    }),
    categoryId: this.fb.control(this.data.task?.category.id ?? '', {
      validators: [Validators.required],
    }),
    taskDate: this.fb.control<Date | null>(
      fromIsoDate(this.data.task?.taskDate ?? this.data.defaultDate),
      {
        validators: [Validators.required, notBeforeDate(this.minDate)],
      },
    ),
    duration: this.fb.control<number | null>(
      this.data.task && this.data.task.duration > 0 ? this.data.task.duration : null,
      {
        validators: [
          Validators.min(TASK_RULES.MIN_HOURS_PER_ENTRY),
          hoursStep(TASK_RULES.HOUR_STEP),
        ],
      },
    ),
    description: this.fb.control(this.data.task?.description ?? '', {
      validators: [optionalMinLength(TASK_RULES.MIN_DESCRIPTION_CHARS)],
    }),
  });

  private readonly existingOtherHours = toSignal(
    this.form.controls.taskDate.valueChanges.pipe(
      startWith(this.form.controls.taskDate.value),
      switchMap((date) => {
        if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
          return of(0);
        }
        return this.taskService.getTasksByDate(toIsoDate(date)).pipe(
          map((daily) => {
            const sum = daily.items
              .filter((t) => t.id !== this.data.task?.id)
              .reduce((acc, t) => acc + t.duration, 0);
            return Math.round(sum * 100) / 100;
          }),
          catchError(() => of(0)),
        );
      }),
    ),
    { initialValue: 0 },
  );

  private readonly enteredDuration = toSignal(
    this.form.controls.duration.valueChanges.pipe(startWith(this.form.controls.duration.value)),
    { initialValue: this.form.controls.duration.value },
  );

  protected readonly projectedDailyHours = computed(() => {
    const raw = this.enteredDuration();
    const numeric =
      raw === null || raw === undefined || (raw as unknown) === '' ? 0 : Number(raw);
    const added = Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
    return Math.round((this.existingOtherHours() + added) * 100) / 100;
  });

  protected readonly showSoftHoursWarning = computed(() => {
    const raw = this.enteredDuration();
    const numeric =
      raw === null || raw === undefined || (raw as unknown) === '' ? 0 : Number(raw);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return false;
    }
    const total = this.projectedDailyHours();
    return (
      total > TASK_RULES.MAX_DAILY_HOURS_SOFT &&
      total <= TASK_RULES.MAX_DAILY_HOURS_HARD
    );
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.optionsSub?.unsubscribe());

    for (const control of Object.values(this.form.controls) as AbstractControl[]) {
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
        if (control.errors?.['serverError']) {
          const { serverError: _, ...rest } = control.errors;
          control.setErrors(Object.keys(rest).length > 0 ? rest : null);
        }
      });
    }
  }

  ngOnInit(): void {
    this.loadOptions();
  }

  protected loadOptions(): void {
    this.optionsSub?.unsubscribe();
    this.loadingOptions.set(true);
    this.optionsError.set(null);

    this.optionsSub = forkJoin({
      projects: this.projectService.getActiveProjects(),
      categories: this.categoryService.getActiveCategories(),
    }).subscribe({
      next: ({ projects, categories }) => {
        this.projects.set(projects);
        this.categories.set(categories);
        this.loadingOptions.set(false);
      },
      error: () => {
        this.loadingOptions.set(false);
        this.optionsError.set(this.i18n.t('taskDialog.loadOptionsError'));
      },
    });
  }

  protected onSubmit(): void {
    this.submitError.set(null);
    clearServerErrors(this.form.controls);

    if (this.form.invalid || this.loadingOptions()) {
      this.form.markAllAsTouched();
      return;
    }

    if (this.saving()) {
      return;
    }

    const raw = this.form.getRawValue();
    if (!raw.taskDate) {
      this.form.controls.taskDate.markAsTouched();
      return;
    }

    const parsedDuration =
      raw.duration === null || raw.duration === undefined || (raw.duration as unknown) === ''
        ? 0
        : Number(raw.duration);

    const payload: CreateTaskRequest | UpdateTaskRequest = {
      title: raw.title.trim(),
      projectId: raw.projectId,
      categoryId: raw.categoryId,
      taskDate: toIsoDate(raw.taskDate),
      duration: parsedDuration,
      description: raw.description.trim() ? raw.description.trim() : null,
    };

    this.saving.set(true);

    const request$ =
      this.isEdit && this.data.task
        ? this.taskService.updateTask(this.data.task.id, payload)
        : this.taskService.createTask(payload);

    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.dialogRef.close(saved);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const generalError = applyProblemErrors(
          err,
          this.form.controls,
          this.i18n.t('taskDialog.saveError'),
        );
        this.submitError.set(generalError);
        this.cdr.markForCheck();
      },
    });
  }
}
