import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { UserAdminService } from '../../../core/api/user-admin.service';
import { I18nService, TranslatePipe } from '../../../core/i18n';
import { UserAdminDto } from '../../../core/models/user-admin.model';
import { applyProblemErrors, clearServerErrors } from '../../../shared/forms/form-utils';

export interface ResetPasswordDialogData {
  readonly user: UserAdminDto;
}

function matchPasswordValidator(newPasswordControl: AbstractControl<string>): ValidatorFn {
  return (confirmControl: AbstractControl): ValidationErrors | null => {
    const confirmValue = String(confirmControl.value ?? '');
    if (!confirmValue) {
      return null;
    }
    return confirmValue === newPasswordControl.value ? null : { mismatch: true };
  };
}

@Component({
  selector: 'app-reset-password-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    TranslatePipe,
  ],
  templateUrl: './reset-password-dialog.component.html',
  styleUrl: './reset-password-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly userAdminService = inject(UserAdminService);
  private readonly dialogRef = inject(MatDialogRef<ResetPasswordDialogComponent, boolean>);
  private readonly i18n = inject(I18nService);

  protected readonly data = inject<ResetPasswordDialogData>(MAT_DIALOG_DATA);
  protected readonly hideNew = signal(true);
  protected readonly hideConfirm = signal(true);
  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);

  private readonly newPasswordControl = this.fb.control('', {
    validators: [Validators.required, Validators.minLength(8), Validators.maxLength(100)],
  });

  readonly form = this.fb.group({
    newPassword: this.newPasswordControl,
    confirmPassword: this.fb.control('', {
      validators: [Validators.required, matchPasswordValidator(this.newPasswordControl)],
    }),
  });

  constructor() {
    this.newPasswordControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.controls.confirmPassword.updateValueAndValidity({ emitEvent: false });
    });
  }

  protected toggleNew(): void {
    this.hideNew.update((v) => !v);
  }

  protected toggleConfirm(): void {
    this.hideConfirm.update((v) => !v);
  }

  protected submit(): void {
    this.formError.set(null);
    clearServerErrors(this.form.controls);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    if (this.submitting()) {
      return;
    }

    this.submitting.set(true);
    const { newPassword } = this.form.getRawValue();

    this.userAdminService.resetPassword(this.data.user.id, newPassword).subscribe({
      next: () => {
        this.submitting.set(false);
        this.dialogRef.close(true);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        const message = applyProblemErrors(
          err,
          this.form.controls,
          this.i18n.t('resetPwDialog.error'),
        );
        this.formError.set(message);
      },
    });
  }
}
