import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { USE_MOCK_DATA } from '../../core/api/api.tokens';
import { AuthService } from '../../core/auth/auth.service';
import { RegisterPage } from './register.page';

describe('RegisterPage', () => {
  let router: Router;
  let auth: AuthService;

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [RegisterPage],
      providers: [
        provideHttpClient(),
        provideRouter([
          { path: 'register', component: RegisterPage },
          { path: 'login', component: RegisterPage },
          { path: 'today', component: RegisterPage },
        ]),
        { provide: USE_MOCK_DATA, useValue: true },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should validate required fields and mismatched passwords', () => {
    const fixture = TestBed.createComponent(RegisterPage);
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    component.form.setValue({
      displayName: 'สมชาย ใจดี',
      username: 'emp03',
      password: 'Password@123',
      confirmPassword: 'Different@123',
    });
    fixture.detectChanges();

    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(component.form.controls.confirmPassword.hasError('mismatch')).toBe(true);
    expect(host.textContent).toContain('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
  });

  it('should show 409 duplicate username error and auto-login new user on valid registration', async () => {
    const fixture = TestBed.createComponent(RegisterPage);
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    vi.spyOn(snackBar, 'open').mockReturnValue({} as never);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    // Duplicate username ('user01') -> 409 error under username
    component.form.setValue({
      displayName: 'พนักงาน ซ้ำ',
      username: 'user01',
      password: 'Password@123',
      confirmPassword: 'Password@123',
    });
    fixture.detectChanges();

    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.form.controls.username.errors?.['serverError']).toContain('ถูกใช้งานแล้ว');
    expect(auth.isAuthenticated()).toBe(false);

    // Valid new employee registration
    component.form.setValue({
      displayName: 'สมชาย ใจดี',
      username: 'emp03',
      password: 'Password@123',
      confirmPassword: 'Password@123',
    });
    fixture.detectChanges();

    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.currentUser()?.role).toBe('user');
    expect(auth.currentUser()?.username).toBe('emp03');
    expect(navSpy).toHaveBeenCalledWith('/today');
  });
});
