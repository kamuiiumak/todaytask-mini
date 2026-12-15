import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { map } from 'rxjs';
import { TaskService } from '../../../core/api/task.service';
import { TASK_RULES } from '../../../core/config/task-rules';
import { I18nService, TranslatePipe } from '../../../core/i18n';
import { TaskDto } from '../../../core/models/task.model';
import {
  applyProblemErrors,
  clearServerErrors,
  optionalMinLength,
  trimmedRequired,
} from '../../../shared/forms/form-utils';

export interface DeleteTaskDialogData {
  task: TaskDto;
}

@Component({
  selector: 'app-delete-task-dialog',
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
  templateUrl: './delete-task-dialog.component.html',
  styleUrl: './delete-task-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteTaskDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly taskService = inject(TaskService);
  private readonly dialogRef = inject(
    MatDialogRef<DeleteTaskDialogComponent, boolean | undefined>,
  );
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly i18n = inject(I18nService);

  protected readonly data = inject<DeleteTaskDialogData>(MAT_DIALOG_DATA);
  protected readonly minReasonChars = TASK_RULES.MIN_DELETE_REASON_CHARS;
  protected readonly saving = signal(false);
  protected readonly submitError = signal<string | null>(null);

  readonly form = this.fb.group({
    reason: this.fb.control('', {
      validators: [trimmedRequired, optionalMinLength(TASK_RULES.MIN_DELETE_REASON_CHARS)],
    }),
  });

  protected readonly trimmedLength = toSignal(
    this.form.controls.reason.valueChanges.pipe(map((value) => value.trim().length)),
    { initialValue: 0 },
  );

  constructor() {
    this.form.controls.reason.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      const control = this.form.controls.reason;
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

    const reason = this.form.controls.reason.value.trim();
    this.saving.set(true);

    this.taskService.softDeleteTask(this.data.task.id, { reason }).subscribe({
      next: () => {
        this.saving.set(false);
        this.dialogRef.close(true);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const generalError = applyProblemErrors(
          err,
          this.form.controls,
          this.i18n.t('deleteDialog.error'),
        );
        this.submitError.set(generalError);
        this.cdr.markForCheck();
      },
    });
  }
}
