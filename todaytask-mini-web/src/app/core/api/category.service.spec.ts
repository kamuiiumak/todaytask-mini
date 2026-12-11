import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { USE_MOCK_DATA } from './api.tokens';
import { CategoryService } from './category.service';
import { MockDataStore } from './mock-data.store';

describe('CategoryService (Mock Mode)', () => {
  let service: CategoryService;
  let store: MockDataStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), { provide: USE_MOCK_DATA, useValue: true }],
    });
    store = TestBed.inject(MockDataStore);
    store.reset('2026-12-02');
    service = TestBed.inject(CategoryService);
  });

  it('should seed 5 initial categories and filter active ones', async () => {
    const all = await firstValueFrom(service.getCategories());
    expect(all).toHaveLength(5);

    const active = await firstValueFrom(service.getActiveCategories());
    expect(active).toHaveLength(4);
    expect(active.every((c) => c.isActive)).toBe(true);
  });

  it('should enforce C1 duplicate name check and allow toggling active status', async () => {
    await expect(
      firstValueFrom(
        service.createCategory({
          nameTh: 'ประชุม',
          nameEn: 'Standup',
        }),
      ),
    ).rejects.toMatchObject({ status: 409 } satisfies Partial<HttpErrorResponse>);

    const target = store.categories.find((c) => c.id === 'cat-4')!;
    const toggled = await firstValueFrom(service.toggleActive(target, true));
    expect(toggled.isActive).toBe(true);
  });

  it('should enforce C2: block delete with 409 when taskCount > 0 and allow when taskCount === 0', async () => {
    await expect(firstValueFrom(service.deleteCategory('cat-1'))).rejects.toMatchObject({
      status: 409,
    } satisfies Partial<HttpErrorResponse>);

    await firstValueFrom(service.deleteCategory('cat-5'));
    const remaining = await firstValueFrom(service.getCategories());
    expect(remaining.some((c) => c.id === 'cat-5')).toBe(false);
  });
});

describe('CategoryService (HTTP Mode)', () => {
  let service: CategoryService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: USE_MOCK_DATA, useValue: false },
      ],
    });
    service = TestBed.inject(CategoryService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should call GET /api/categories?activeOnly=true and PUT /api/categories/{id} for toggleActive', () => {
    service.getActiveCategories().subscribe();
    const listReq = httpMock.expectOne((r) => r.url === '/api/categories');
    expect(listReq.request.method).toBe('GET');
    expect(listReq.request.params.get('activeOnly')).toBe('true');
    listReq.flush([]);

    service
      .toggleActive({ id: 'cat-4', nameTh: 'งานธุรการ', nameEn: 'Admin' }, true)
      .subscribe();
    const putReq = httpMock.expectOne('/api/categories/cat-4');
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual({
      nameTh: 'งานธุรการ',
      nameEn: 'Admin',
      isActive: true,
    });
    putReq.flush({ id: 'cat-4', nameTh: 'งานธุรการ', nameEn: 'Admin', isActive: true, taskCount: 0 });
  });
});
