import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  inject,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { TranslatePipe } from '../../core/i18n';
import { extractProblemMessage } from '../../core/interceptors/problem-details.interceptor';
import { applyProblemErrors, clearServerErrors } from '../../shared/forms/form-utils';
import { LanguageSwitcherComponent } from '../../shared/language-switcher/language-switcher.component';
import {
  SupportRequestDialogComponent,
  SupportRequestDialogData,
} from './support-request-dialog/support-request-dialog.component';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    LanguageSwitcherComponent,
    TranslatePipe,
  ],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly hidePassword = signal(true);
  protected readonly loading = signal(false);
  protected readonly submitError = signal<string | null>(null);

  readonly form = this.fb.group({
    username: this.fb.control('', { validators: [Validators.required] }),
    password: this.fb.control('', { validators: [Validators.required] }),
  });

  protected togglePassword(): void {
    this.hidePassword.update((v) => !v);
  }

  protected openSupportDialog(): void {
    this.dialog.open<SupportRequestDialogComponent, SupportRequestDialogData, boolean>(
      SupportRequestDialogComponent,
      {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: 'first-tabbable',
        data: { initialUsername: this.form.controls.username.value.trim() },
      },
    );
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
    const { username, password } = this.form.getRawValue();

    this.auth.login({ username, password }).subscribe({
      next: () => {
        this.loading.set(false);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const safeTarget =
          returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('/login')
            ? returnUrl
            : '/today';
        void this.router.navigateByUrl(safeTarget);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        if (err instanceof HttpErrorResponse && err.status === 401) {
          this.submitError.set(extractProblemMessage(err));
        } else {
          const message = applyProblemErrors(
            err,
            this.form.controls,
            'ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่อีกครั้ง',
          );
          this.submitError.set(message);
        }
        this.cdr.markForCheck();
      },
    });
  }
}
