import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideRouter(routes)],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the 4 navigation menu items', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('วันนี้');
    expect(text).toContain('งานทั้งหมด');
    expect(text).toContain('จัดการโครงการ');
    expect(text).toContain('หมวดหมู่งาน');
  });

  it('should redirect root path to /today and lazy-load all 4 routes', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    // หน้า /today จะเติม ?date=yyyy-MM-dd ลง URL เอง จึงตรวจเฉพาะส่วน path
    expect(router.url).toMatch(/^\/today(\?|$)/);

    await router.navigateByUrl('/tasks');
    expect(router.url).toBe('/tasks');

    await router.navigateByUrl('/projects');
    expect(router.url).toBe('/projects');

    await router.navigateByUrl('/categories');
    expect(router.url).toBe('/categories');
  });
});
