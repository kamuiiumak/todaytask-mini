import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { CategoryService } from '../../../core/api/category.service';
import { I18nService, TranslatePipe } from '../../../core/i18n';
import { CategoryDto } from '../../../core/models/category.model';
import { ProblemDetails } from '../../../core/models/common.model';

export interface CategoryDialogData {
  mode: 'create' | 'edit';
  category?: CategoryDto;
}

/** C1: ต้องกรอกชื่อ และห้ามเป็นช่องว่างล้วน */
function trimmedRequired(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value;
  return typeof value === 'string' && value.trim().length > 0 ? null : { required: true };
}

@Component({
  selector: 'app-category-dialog',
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
  templateUrl: './category-dialog.component.html',
  styleUrl: './category-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly categoryService = inject(CategoryService);
  private readonly dialogRef = inject(MatDialogRef<CategoryDialogComponent, CategoryDto>);
  private readonly i18n = inject(I18nService);

  protected readonly data = inject<CategoryDialogData>(MAT_DIALOG_DATA);
  protected readonly isEdit = this.data.mode === 'edit';

  protected readonly saving = signal(false);
  protected readonly submitError = signal<string | null>(null);

  readonly form = this.fb.group({
    nameTh: this.fb.control(this.data.category?.nameTh ?? '', {
      validators: [trimmedRequired, Validators.maxLength(100)],
    }),
    nameEn: this.fb.control(this.data.category?.nameEn ?? '', {
      validators: [trimmedRequired, Validators.maxLength(100)],
    }),
  });

  constructor() {
    // เมื่อผู้ใช้แก้ไขช่องใด ให้ล้าง error จาก server ของช่องนั้น
    for (const key of ['nameTh', 'nameEn'] as const) {
      this.form.controls[key].valueChanges.subscribe(() => this.clearServerError(key));
    }
  }

  protected onSubmit(): void {
    this.submitError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.saving()) {
      return;
    }

    const raw = this.form.getRawValue();
    const nameTh = raw.nameTh.trim();
    const nameEn = raw.nameEn.trim();

    this.saving.set(true);

    const request$ =
      this.isEdit && this.data.category
        ? this.categoryService.updateCategory(this.data.category.id, {
            nameTh,
            nameEn,
            isActive: this.data.category.isActive,
          })
        : this.categoryService.createCategory({ nameTh, nameEn, isActive: true });

    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.dialogRef.close(saved);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.handleSubmitError(err);
      },
    });
  }

  private handleSubmitError(err: unknown): void {
    if (!(err instanceof HttpErrorResponse)) {
      this.submitError.set(this.i18n.t('categoryDialog.unexpectedError'));
      return;
    }

    const problem = err.error as ProblemDetails | undefined;
    let mappedToField = false;

    for (const key of ['nameTh', 'nameEn'] as const) {
      const message = problem?.errors?.[key]?.[0];
      if (message) {
        const control = this.form.controls[key];
        control.setErrors({ ...(control.errors ?? {}), serverError: message });
        control.markAsTouched();
        mappedToField = true;
      }
    }

    if (!mappedToField) {
      this.submitError.set(
        problem?.detail ?? problem?.title ?? this.i18n.t('categoryDialog.saveError'),
      );
    }
  }

  private clearServerError(key: 'nameTh' | 'nameEn'): void {
    const control = this.form.controls[key];
    const errors = control.errors;
    if (errors?.['serverError']) {
      const { serverError: _removed, ...rest } = errors;
      control.setErrors(Object.keys(rest).length > 0 ? rest : null);
    }
  }
}
