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
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../../core/auth/auth.service';
import { applyProblemErrors, clearServerErrors } from '../../../shared/forms/form-utils';

function matchNewPasswordValidator(newPasswordControl: AbstractControl<string>): ValidatorFn {
  return (confirmControl: AbstractControl): ValidationErrors | null => {
    const confirmValue = String(confirmControl.value ?? '');
    if (!confirmValue) {
      return null;
    }
    return confirmValue === newPasswordControl.value ? null : { mismatch: true };
  };
}

@Component({
  selector: 'app-change-password-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './change-password-dialog.component.html',
  styleUrl: './change-password-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangePasswordDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly dialogRef = inject(MatDialogRef<ChangePasswordDialogComponent, boolean>);

  protected readonly hideCurrent = signal(true);
  protected readonly hideNew = signal(true);
  protected readonly hideConfirm = signal(true);
  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);

  private readonly newPasswordControl = this.fb.control('', {
    validators: [Validators.required, Validators.minLength(8), Validators.maxLength(100)],
  });

  readonly form = this.fb.group({
    currentPassword: this.fb.control('', { validators: [Validators.required] }),
    newPassword: this.newPasswordControl,
    confirmPassword: this.fb.control('', {
      validators: [Validators.required, matchNewPasswordValidator(this.newPasswordControl)],
    }),
  });

  constructor() {
    this.newPasswordControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.controls.confirmPassword.updateValueAndValidity({ emitEvent: false });
    });
  }

  protected toggleCurrent(): void {
    this.hideCurrent.update((v) => !v);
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
    const { currentPassword, newPassword } = this.form.getRawValue();

    this.auth.changePassword(currentPassword, newPassword).subscribe({
      next: () => {
        this.submitting.set(false);
        this.dialogRef.close(true);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        const message = applyProblemErrors(
          err,
          this.form.controls,
          'ไม่สามารถเปลี่ยนรหัสผ่านได้ กรุณาลองใหม่อีกครั้ง',
        );
        this.formError.set(message);
      },
    });
  }
}
