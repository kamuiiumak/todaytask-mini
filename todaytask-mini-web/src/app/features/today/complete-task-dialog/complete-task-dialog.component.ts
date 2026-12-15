import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TaskService } from '../../../core/api/task.service';
import { TASK_RULES } from '../../../core/config/task-rules';
import { I18nService, TranslatePipe } from '../../../core/i18n';
import { TaskDto } from '../../../core/models/task.model';
import {
  applyProblemErrors,
  clearServerErrors,
  hoursStep,
} from '../../../shared/forms/form-utils';

export interface CompleteTaskDialogData {
  task: TaskDto;
}

@Component({
  selector: 'app-complete-task-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslatePipe,
  ],
  templateUrl: './complete-task-dialog.component.html',
  styleUrl: './complete-task-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompleteTaskDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly taskService = inject(TaskService);
  private readonly dialogRef = inject(
    MatDialogRef<CompleteTaskDialogComponent, TaskDto | undefined>,
  );
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly i18n = inject(I18nService);

  protected readonly data = inject<CompleteTaskDialogData>(MAT_DIALOG_DATA);
  protected readonly rules = TASK_RULES;
  protected readonly saving = signal(false);
  protected readonly submitError = signal<string | null>(null);

  readonly form = this.fb.group({
    duration: this.fb.control<number | null>(
      this.data.task.duration > 0 ? this.data.task.duration : null,
      {
        validators: [
          Validators.required,
          Validators.min(TASK_RULES.MIN_HOURS_PER_ENTRY),
          hoursStep(TASK_RULES.HOUR_STEP),
        ],
      },
    ),
  });

  constructor() {
    this.form.controls.duration.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      const control = this.form.controls.duration;
      if (control.errors?.['serverError']) {
        const { serverError: _, ...rest } = control.errors;
        control.setErrors(Object.keys(rest).length > 0 ? rest : null);
      }
    });
  }

  protected onSubmit(): void {
    this.submitError.set(null);
    clearServerErrors(this.form.controls);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    if (this.saving()) {
      return;
    }

    const duration = Number(this.form.controls.duration.value);
    this.saving.set(true);

    this.taskService.completeTask(this.data.task.id, { duration }).subscribe({
      next: (completed) => {
        this.saving.set(false);
        this.dialogRef.close(completed);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const generalError = applyProblemErrors(
          err,
          this.form.controls,
          this.i18n.t('completeDialog.error'),
        );
        this.submitError.set(generalError);
        this.cdr.markForCheck();
      },
    });
  }
}
