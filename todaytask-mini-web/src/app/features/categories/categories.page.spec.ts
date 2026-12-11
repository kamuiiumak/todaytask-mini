import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject, throwError } from 'rxjs';
import { USE_MOCK_DATA } from '../../core/api/api.tokens';
import { CategoryService } from '../../core/api/category.service';
import { MockDataStore } from '../../core/api/mock-data.store';
import { CategoryDto } from '../../core/models/category.model';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog.component';
import { CategoriesPage } from './categories.page';

describe('CategoriesPage', () => {
  let store: MockDataStore;
  let categoryService: CategoryService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CategoriesPage],
      providers: [provideHttpClient(), { provide: USE_MOCK_DATA, useValue: true }],
    }).compileComponents();

    store = TestBed.inject(MockDataStore);
    store.reset('2026-12-02');
    categoryService = TestBed.inject(CategoryService);
  });

  function createPage(): ComponentFixture<CategoriesPage> {
    const fixture = TestBed.createComponent(CategoriesPage);
    // ใช้ instance เดียวกับที่ component ได้รับจริง และกัน overlay ของ snackbar ในเทสต์
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    vi.spyOn(snackBar, 'open').mockReturnValue({} as never);
    fixture.detectChanges();
    return fixture;
  }

  function mockDialogResult<T>(fixture: ComponentFixture<CategoriesPage>, result: T) {
    const dialog = fixture.debugElement.injector.get(MatDialog);
    return vi.spyOn(dialog, 'open').mockReturnValue({
      afterClosed: () => of(result),
    } as unknown as MatDialogRef<unknown, T>);
  }

  it('should render 5 seeded categories in the table', () => {
    const fixture = createPage();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(5);
    expect(host.textContent).toContain('ประชุม');
    expect(host.textContent).toContain('Development');
    expect(host.querySelectorAll('mat-slide-toggle')).toHaveLength(5);
  });

  it('should show delete button only for categories whose taskCount is 0 (C2)', () => {
    const fixture = createPage();
    const host = fixture.nativeElement as HTMLElement;

    const deleteButtons = Array.from(
      host.querySelectorAll<HTMLButtonElement>('button[aria-label^="ลบหมวดหมู่"]'),
    );

    // seed: cat-4 (งานธุรการ) และ cat-5 (วิจัย) ไม่มีงานใช้งาน
    expect(deleteButtons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'ลบหมวดหมู่ งานธุรการ',
      'ลบหมวดหมู่ วิจัย',
    ]);
  });

  it('should save immediately when the slide toggle is switched', () => {
    const fixture = createPage();
    const host = fixture.nativeElement as HTMLElement;
    const toggleSpy = vi.spyOn(categoryService, 'toggleActive');

    const firstSwitch = host.querySelector<HTMLButtonElement>('mat-slide-toggle button');
    expect(firstSwitch?.getAttribute('aria-checked')).toBe('true');

    firstSwitch?.click();
    fixture.detectChanges();

    expect(toggleSpy).toHaveBeenCalledWith(expect.objectContaining({ id: 'cat-1' }), false);
    expect(store.categories.find((c) => c.id === 'cat-1')?.isActive).toBe(false);
    expect(
      host.querySelector<HTMLButtonElement>('mat-slide-toggle button')?.getAttribute('aria-checked'),
    ).toBe('false');
  });

  it('should rollback the slide toggle to its previous value when the API fails', () => {
    const fixture = createPage();
    const host = fixture.nativeElement as HTMLElement;
    vi.spyOn(categoryService, 'toggleActive').mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { status: 500, title: 'Server Error' },
          }),
      ),
    );

    const firstSwitch = host.querySelector<HTMLButtonElement>('mat-slide-toggle button');
    expect(firstSwitch?.getAttribute('aria-checked')).toBe('true');

    firstSwitch?.click();
    fixture.detectChanges();

    expect(
      host.querySelector<HTMLButtonElement>('mat-slide-toggle button')?.getAttribute('aria-checked'),
    ).toBe('true');
    expect(store.categories.find((c) => c.id === 'cat-1')?.isActive).toBe(true);
  });

  it('should open confirm dialog and delete the category only after confirming', () => {
    const fixture = createPage();
    const host = fixture.nativeElement as HTMLElement;
    const openSpy = mockDialogResult(fixture, true);

    host.querySelector<HTMLButtonElement>('button[aria-label="ลบหมวดหมู่ วิจัย"]')?.click();
    fixture.detectChanges();

    expect(openSpy).toHaveBeenCalledTimes(1);
    const [component, config] = openSpy.mock.calls[0] as unknown as [
      unknown,
      { data: { destructive: boolean } },
    ];
    expect(component).toBe(ConfirmDialogComponent);
    expect(config.data.destructive).toBe(true);

    expect(store.categories.some((c) => c.id === 'cat-5')).toBe(false);
    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(4);
  });

  it('should NOT delete the category when confirm dialog is cancelled', () => {
    const fixture = createPage();
    const host = fixture.nativeElement as HTMLElement;
    mockDialogResult(fixture, false);

    host.querySelector<HTMLButtonElement>('button[aria-label="ลบหมวดหมู่ วิจัย"]')?.click();
    fixture.detectChanges();

    expect(store.categories.some((c) => c.id === 'cat-5')).toBe(true);
    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(5);
  });

  it('should reload the table after the add/edit dialog returns a saved category', () => {
    const fixture = createPage();
    const host = fixture.nativeElement as HTMLElement;

    const created: CategoryDto = {
      id: 'cat-new',
      nameTh: 'ติดตามผล',
      nameEn: 'Follow-up',
      isActive: true,
      taskCount: 0,
    };
    store.categories = [...store.categories, created];
    mockDialogResult(fixture, created);

    host.querySelector<HTMLButtonElement>('header button')?.click();
    fixture.detectChanges();

    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(6);
    expect(host.textContent).toContain('ติดตามผล');
  });

  it('should show loading state then empty state when there are no categories', () => {
    const pending$ = new Subject<CategoryDto[]>();
    vi.spyOn(categoryService, 'getCategories').mockReturnValue(pending$.asObservable());

    const fixture = createPage();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('mat-spinner')).not.toBeNull();
    expect(host.textContent).toContain('กำลังโหลดข้อมูลหมวดหมู่...');

    pending$.next([]);
    pending$.complete();
    fixture.detectChanges();

    expect(host.querySelector('mat-spinner')).toBeNull();
    expect(host.querySelector('app-empty-state')).not.toBeNull();
    expect(host.textContent).toContain('ยังไม่มีหมวดหมู่งาน');
  });

  it('should show error state and retry successfully', () => {
    const getSpy = vi
      .spyOn(categoryService, 'getCategories')
      .mockReturnValueOnce(throwError(() => new Error('API Error')))
      .mockReturnValueOnce(of([]));

    const fixture = createPage();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('.categories-page__error')).not.toBeNull();
    expect(host.textContent).toContain('ไม่สามารถโหลดรายการหมวดหมู่ได้');

    host.querySelector<HTMLButtonElement>('.categories-page__error button')?.click();
    fixture.detectChanges();

    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(host.querySelector('app-empty-state')).not.toBeNull();
  });
});
