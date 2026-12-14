import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  inject,
  signal,
} from '@angular/core';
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
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { TranslatePipe } from '../../core/i18n';
import { applyProblemErrors, clearServerErrors } from '../../shared/forms/form-utils';
import { LanguageSwitcherComponent } from '../../shared/language-switcher/language-switcher.component';

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,50}$/;

function matchPasswordValidator(passwordControl: AbstractControl<string>): ValidatorFn {
  return (confirmControl: AbstractControl): ValidationErrors | null => {
    const confirmValue = String(confirmControl.value ?? '');
    if (!confirmValue) {
      return null;
    }
    return confirmValue === passwordControl.value ? null : { mismatch: true };
  };
}

@Component({
  selector: 'app-register-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    LanguageSwitcherComponent,
    TranslatePipe,
  ],
  templateUrl: './register.page.html',
  styleUrl: './register.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterPage {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly hidePassword = signal(true);
  protected readonly hideConfirm = signal(true);
  protected readonly loading = signal(false);
  protected readonly submitError = signal<string | null>(null);

  private readonly passwordControl = this.fb.control('', {
    validators: [Validators.required, Validators.minLength(8), Validators.maxLength(100)],
  });

  readonly form = this.fb.group({
    displayName: this.fb.control('', {
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(100)],
    }),
    username: this.fb.control('', {
      validators: [Validators.required, Validators.pattern(USERNAME_PATTERN)],
    }),
    password: this.passwordControl,
    confirmPassword: this.fb.control('', {
      validators: [Validators.required, matchPasswordValidator(this.passwordControl)],
    }),
  });

  constructor() {
    this.passwordControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.controls.confirmPassword.updateValueAndValidity({ emitEvent: false });
    });
  }

  protected togglePassword(): void {
    this.hidePassword.update((v) => !v);
  }

  protected toggleConfirm(): void {
    this.hideConfirm.update((v) => !v);
  }

  protected onSubmit(): void {
    this.submitError.set(null);
    clearServerErrors(this.form.controls);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    if (this.loading()) {
      return;
    }

    this.loading.set(true);
    const { displayName, username, password } = this.form.getRawValue();

    this.auth.register({ displayName, username, password }).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.snackBar.open(`สมัครสมาชิกสำเร็จ ยินดีต้อนรับ ${res.user.displayName}`, 'ปิด', {
          duration: 3000,
        });
        void this.router.navigateByUrl('/today');
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const message = applyProblemErrors(
          err,
          this.form.controls,
          'ไม่สามารถสมัครสมาชิกได้ กรุณาลองใหม่อีกครั้ง',
        );
        this.submitError.set(message);
        this.cdr.markForCheck();
      },
    });
  }
}
