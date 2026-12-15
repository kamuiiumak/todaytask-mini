import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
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
import { MatSelectModule } from '@angular/material/select';
import { ProjectService } from '../../../core/api/project.service';
import { PROJECT_RULES } from '../../../core/config/task-rules';
import { I18nService, TranslatePipe, TranslationKey } from '../../../core/i18n';
import { ProblemDetails } from '../../../core/models/common.model';
import {
  CreateProjectRequest,
  ProjectDto,
  ProjectStatus,
  UpdateProjectRequest,
} from '../../../core/models/project.model';
import {
  PROJECT_PRESET_COLORS,
  PROJECT_STATUS_OPTIONS,
  trimmedRequiredValidator,
} from '../project-status';

export interface ProjectDialogData {
  mode: 'create' | 'edit';
  project?: ProjectDto;
}

@Component({
  selector: 'app-project-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslatePipe,
  ],
  templateUrl: './project-dialog.component.html',
  styleUrl: './project-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly projectService = inject(ProjectService);
  private readonly dialogRef = inject(MatDialogRef<ProjectDialogComponent, ProjectDto | undefined>);
  private readonly cdr = inject(ChangeDetectorRef);
  protected readonly i18n = inject(I18nService);

  protected readonly data = inject<ProjectDialogData>(MAT_DIALOG_DATA);
  protected readonly isEdit = this.data.mode === 'edit';
  protected readonly statusOptions = computed(() =>
    PROJECT_STATUS_OPTIONS.map((opt) => ({
      value: opt.value,
      label: this.i18n.t(`projectStatus.${opt.value}` as TranslationKey),
    })),
  );
  protected readonly presetColors = PROJECT_PRESET_COLORS;
  protected readonly maxCodeLength = PROJECT_RULES.CODE_MAX_LENGTH;

  protected readonly saving = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly codeServerError = signal<string | null>(null);

  readonly form = this.fb.group({
    code: this.fb.control(this.data.project?.code ?? '', {
      validators: [
        trimmedRequiredValidator,
        Validators.maxLength(PROJECT_RULES.CODE_MAX_LENGTH),
        Validators.pattern(PROJECT_RULES.CODE_REGEX),
      ],
    }),
    name: this.fb.control(this.data.project?.name ?? '', {
      validators: [trimmedRequiredValidator, Validators.maxLength(120)],
    }),
    color: this.fb.control(this.data.project?.color ?? PROJECT_PRESET_COLORS[0], {
      validators: [Validators.required, Validators.pattern(/^#[0-9A-Fa-f]{6}$/)],
    }),
    status: this.fb.control<ProjectStatus>(this.data.project?.status ?? 'active', {
      validators: [Validators.required],
    }),
  });

  constructor() {
    this.form.controls.code.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      const upper = value.toUpperCase();
      if (value !== upper) {
        this.form.controls.code.setValue(upper, { emitEvent: false });
      }
      this.clearServerCodeError();
    });
  }

  protected onCodeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const upper = input.value.toUpperCase();
    if (input.value !== upper) {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      this.form.controls.code.setValue(upper);
      input.value = upper;
      if (start !== null && end !== null) {
        input.setSelectionRange(start, end);
      }
    }
  }

  protected selectPresetColor(color: string): void {
    this.form.controls.color.setValue(color);
    this.form.controls.color.markAsDirty();
  }

  protected onSubmit(): void {
    this.submitError.set(null);
    this.clearServerCodeError();

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    if (this.saving()) {
      return;
    }

    const raw = this.form.getRawValue();
    const payload: CreateProjectRequest | UpdateProjectRequest = {
      code: raw.code.trim().toUpperCase(),
      name: raw.name.trim(),
      color: raw.color,
      status: raw.status,
    };

    this.saving.set(true);

    const request$ =
      this.isEdit && this.data.project
        ? this.projectService.updateProject(this.data.project.id, payload)
        : this.projectService.createProject(payload);

    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.dialogRef.close(saved);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.handleSubmitError(err);
        this.cdr.markForCheck();
      },
    });
  }

  private clearServerCodeError(): void {
    if (this.codeServerError() !== null) {
      this.codeServerError.set(null);
    }

    const errors = this.form.controls.code.errors;
    if (errors?.['serverError']) {
      const { serverError: _, ...remaining } = errors;
      this.form.controls.code.setErrors(Object.keys(remaining).length > 0 ? remaining : null);
    }
  }

  private handleSubmitError(err: unknown): void {
    if (!(err instanceof HttpErrorResponse)) {
      this.submitError.set(this.i18n.t('projectDialog.unexpectedError'));
      return;
    }

    const problem = err.error as ProblemDetails | undefined;

    if (err.status === 409) {
      const duplicateMsg =
        problem?.errors?.['code']?.[0] ??
        problem?.detail ??
        this.i18n.t('projectDialog.codeDuplicate');
      this.setCodeServerError(duplicateMsg);
      return;
    }

    if (err.status === 400 && problem?.errors) {
      let mappedToField = false;

      const codeErrors = problem.errors['code'];
      if (codeErrors && codeErrors.length > 0) {
        this.setCodeServerError(codeErrors[0]);
        mappedToField = true;
      }

      const nameErrors = problem.errors['name'];
      if (nameErrors && nameErrors.length > 0) {
        this.form.controls.name.setErrors({
          ...(this.form.controls.name.errors ?? {}),
          serverError: nameErrors[0],
        });
        this.form.controls.name.markAsTouched();
        mappedToField = true;
      }

      if (!mappedToField) {
        this.submitError.set(
          problem.detail ?? problem.title ?? this.i18n.t('projectDialog.invalidData'),
        );
      }
      return;
    }

    this.submitError.set(
      problem?.detail ?? problem?.title ?? this.i18n.t('projectDialog.saveError'),
    );
  }

  private setCodeServerError(message: string): void {
    this.codeServerError.set(message);
    this.form.controls.code.setErrors({
      ...(this.form.controls.code.errors ?? {}),
      serverError: message,
    });
    this.form.controls.code.markAsTouched();
  }
}
