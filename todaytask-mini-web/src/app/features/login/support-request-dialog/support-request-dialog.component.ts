import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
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
import { MatSelectModule } from '@angular/material/select';
import { SupportRequestService } from '../../../core/api/support-request.service';
import { I18nService, TranslatePipe } from '../../../core/i18n';
import { SupportRequestType } from '../../../core/models/support-request.model';
import { applyProblemErrors, clearServerErrors } from '../../../shared/forms/form-utils';

export interface SupportRequestDialogData {
  readonly initialUsername?: string;
}

function matchRequestedPasswordValidator(
  passwordControl: AbstractControl<string>,
  typeControl: AbstractControl<SupportRequestType>,
): ValidatorFn {
  return (confirmControl: AbstractControl): ValidationErrors | null => {
    if (typeControl.value !== 'forgot_password') {
      return null;
    }
    const confirmValue = String(confirmControl.value ?? '');
    if (!confirmValue) {
      return null;
    }
    return confirmValue === passwordControl.value ? null : { mismatch: true };
  };
}

@Component({
  selector: 'app-support-request-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    TranslatePipe,
  ],
  templateUrl: './support-request-dialog.component.html',
  styleUrl: './support-request-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupportRequestDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly supportService = inject(SupportRequestService);
  private readonly dialogRef = inject(MatDialogRef<SupportRequestDialogComponent, boolean>);
  private readonly data = inject<SupportRequestDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  protected readonly i18n = inject(I18nService);

  protected readonly requestTypeOptions = computed<
    ReadonlyArray<{ readonly value: SupportRequestType; readonly label: string }>
  >(() => [
    { value: 'forgot_password', label: this.i18n.t('support.typeForgotPassword') },
    { value: 'account_issue', label: this.i18n.t('support.typeAccountIssue') },
    { value: 'other', label: this.i18n.t('support.typeOther') },
  ]);

  protected readonly hidePassword = signal(true);
  protected readonly hideConfirm = signal(true);
  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly submittedMessage = signal<string | null>(null);
  protected readonly submittedType = signal<SupportRequestType>('forgot_password');

  private readonly requestTypeControl = this.fb.control<SupportRequestType>('forgot_password', {
    validators: [Validators.required],
  });

  private readonly requestedPasswordControl = this.fb.control('', {
    validators: [Validators.required, Validators.minLength(8), Validators.maxLength(100)],
  });

  readonly form = this.fb.group({
    username: this.fb.control(this.data?.initialUsername?.trim() ?? '', {
      validators: [Validators.required, Validators.maxLength(50)],
    }),
    requestType: this.requestTypeControl,
    requestedPassword: this.requestedPasswordControl,
    confirmPassword: this.fb.control('', {
      validators: [
        Validators.required,
        matchRequestedPasswordValidator(this.requestedPasswordControl, this.requestTypeControl),
      ],
    }),
    contactInfo: this.fb.control('', {
      validators: [Validators.maxLength(120)],
    }),
    message: this.fb.control('', {
      validators: [Validators.maxLength(500)],
    }),
  });

  constructor() {
    this.requestTypeControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((type) => {
      const isForgot = type === 'forgot_password';
      if (isForgot) {
        this.requestedPasswordControl.setValidators([
          Validators.required,
          Validators.minLength(8),
          Validators.maxLength(100),
        ]);
        this.form.controls.confirmPassword.setValidators([
          Validators.required,
          matchRequestedPasswordValidator(this.requestedPasswordControl, this.requestTypeControl),
        ]);
      } else {
        this.requestedPasswordControl.clearValidators();
        this.requestedPasswordControl.setValue('', { emitEvent: false });
        this.form.controls.confirmPassword.clearValidators();
        this.form.controls.confirmPassword.setValue('', { emitEvent: false });
      }
      this.requestedPasswordControl.updateValueAndValidity({ emitEvent: false });
      this.form.controls.confirmPassword.updateValueAndValidity({ emitEvent: false });
    });

    this.requestedPasswordControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.controls.confirmPassword.updateValueAndValidity({ emitEvent: false });
    });
  }

  protected togglePassword(): void {
    this.hidePassword.update((v) => !v);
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
    const { username, requestType, requestedPassword, contactInfo, message } =
      this.form.getRawValue();

    this.supportService
      .create({
        username: username.trim(),
        requestType,
        requestedPassword: requestType === 'forgot_password' ? requestedPassword : undefined,
        contactInfo: contactInfo.trim() || undefined,
        message: message.trim() || undefined,
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.submittedType.set(requestType);
          this.submittedMessage.set(res.message);
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          const errorMessage = applyProblemErrors(
            err,
            this.form.controls,
            this.i18n.t('supportDialog.error'),
          );
          this.formError.set(errorMessage);
        },
      });
  }

  protected closeSuccess(): void {
    this.dialogRef.close(true);
  }
}
