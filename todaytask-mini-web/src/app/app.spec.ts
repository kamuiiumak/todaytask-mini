import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { USE_MOCK_DATA } from './core/api/api.tokens';
import { AuthService } from './core/auth/auth.service';
import { UserRole } from './core/models/auth.model';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideRouter(routes),
        { provide: USE_MOCK_DATA, useValue: true },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  function signInAs(role: UserRole): void {
    const auth = TestBed.inject(AuthService);
    auth.setSession({
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      user: {
        id: role === 'admin' ? 'u-admin' : 'u-001',
        username: role === 'admin' ? 'admin' : 'user01',
        displayName: role === 'admin' ? 'ผู้ดูแลระบบ' : 'ธนกร ส.',
        role,
      },
    });
  }

  it('should create the app and redirect unauthenticated users to /login', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    await router.navigateByUrl('/today');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(router.url).toMatch(/^\/login(\?|$)/);
  });

  it('should render only employee menu items for role "user" and block /projects & /categories', async () => {
    signInAs('user');
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);

    await router.navigateByUrl('/today');
    fixture.detectChanges();
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('วันนี้');
    expect(text).toContain('งานทั้งหมด');
    expect(text).not.toContain('จัดการโครงการ');
    expect(text).not.toContain('หมวดหมู่งาน');
    expect(text).not.toContain('จัดการผู้ใช้งาน');
    expect(text).not.toContain('คำขอช่วยเหลือ');
    expect(text).toContain('ธนกร ส.');

    // Direct navigation to admin-only routes redirects back to /today
    await router.navigateByUrl('/projects');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url).toMatch(/^\/today(\?|$)/);

    await router.navigateByUrl('/categories');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url).toMatch(/^\/today(\?|$)/);

    await router.navigateByUrl('/users');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url).toMatch(/^\/today(\?|$)/);

    await router.navigateByUrl('/support-requests');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url).toMatch(/^\/today(\?|$)/);
  });

  it('should render all 6 navigation menu items across 2 sections for role "admin" and allow all routes', async () => {
    signInAs('admin');
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);

    await router.navigateByUrl('/today');
    fixture.detectChanges();
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('เมนูงาน');
    expect(text).toContain('ผู้ดูแลระบบ');
    expect(text).toContain('วันนี้');
    expect(text).toContain('งานทั้งหมด');
    expect(text).toContain('จัดการโครงการ');
    expect(text).toContain('หมวดหมู่งาน');
    expect(text).toContain('จัดการผู้ใช้งาน');
    expect(text).toContain('คำขอช่วยเหลือ');

    await router.navigateByUrl('/tasks');
    expect(router.url).toBe('/tasks');

    await router.navigateByUrl('/projects');
    expect(router.url).toBe('/projects');

    await router.navigateByUrl('/categories');
    expect(router.url).toBe('/categories');

    await router.navigateByUrl('/users');
    expect(router.url).toBe('/users');

    await router.navigateByUrl('/support-requests');
    expect(router.url).toBe('/support-requests');
  });
});
