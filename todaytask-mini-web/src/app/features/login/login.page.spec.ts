import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { USE_MOCK_DATA } from '../../core/api/api.tokens';
import { AuthService } from '../../core/auth/auth.service';
import { LoginPage } from './login.page';

describe('LoginPage', () => {
  let router: Router;
  let auth: AuthService;

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideHttpClient(),
        provideRouter([
          { path: 'login', component: LoginPage },
          { path: 'register', component: LoginPage },
          { path: 'today', component: LoginPage },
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

  it('should render login form and validate required fields', () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('TodayTask Mini');
    expect(host.textContent).toContain('สมัครสมาชิก');
    expect(host.querySelector('.login-card__demo')).toBeNull();

    const formEl = host.querySelector('form')!;
    formEl.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(host.textContent).toContain('กรุณาระบุชื่อผู้ใช้');
    expect(host.textContent).toContain('กรุณาระบุรหัสผ่าน');
  });

  it('should show error on invalid credentials and navigate to /today when valid user logs in', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    component.form.setValue({ username: 'user01', password: 'WrongPassword' });
    fixture.detectChanges();

    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(host.querySelector('.login-card__alert')?.textContent).toContain(
      'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง',
    );
    expect(auth.isAuthenticated()).toBe(false);

    // กรอกบัญชี admin ด้วยตนเองแล้วเข้าสู่ระบบ
    component.form.setValue({ username: 'admin', password: 'Admin@1234' });
    fixture.detectChanges();

    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.isAdmin()).toBe(true);
    expect(navSpy).toHaveBeenCalledWith('/today');
  });
});
