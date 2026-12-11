import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { USE_MOCK_DATA } from './api.tokens';
import { MockDataStore } from './mock-data.store';
import { ProjectService } from './project.service';

describe('ProjectService (Mock Mode)', () => {
  let service: ProjectService;
  let store: MockDataStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), { provide: USE_MOCK_DATA, useValue: true }],
    });
    store = TestBed.inject(MockDataStore);
    store.reset('2026-12-02');
    service = TestBed.inject(ProjectService);
  });

  it('should seed 3 initial projects and filter active projects', async () => {
    const all = await firstValueFrom(service.getProjects());
    expect(all).toHaveLength(3);

    const active = await firstValueFrom(service.getActiveProjects());
    expect(active).toHaveLength(2);
    expect(active.every((p) => p.status === 'active')).toBe(true);
  });

  it('should auto-uppercase project code (P1) and reject duplicate code with 409', async () => {
    const created = await firstValueFrom(
      service.createProject({
        code: 'bt-crm',
        name: 'ระบบลูกค้าสัมพันธ์',
        color: '#7c3aed',
        status: 'active',
      }),
    );

    expect(created.code).toBe('BT-CRM');

    await expect(
      firstValueFrom(
        service.createProject({
          code: 'BT-HRMS',
          name: 'ซ้ำกับโครงการเดิม',
          color: '#000000',
          status: 'active',
        }),
      ),
    ).rejects.toMatchObject({
      status: 409,
    } satisfies Partial<HttpErrorResponse>);
  });

  it('should reject invalid project code format (P1)', async () => {
    await expect(
      firstValueFrom(
        service.createProject({
          code: 'INVALID CODE!',
          name: 'รหัสผิดรูปแบบ',
          color: '#000000',
          status: 'active',
        }),
      ),
    ).rejects.toMatchObject({
      status: 400,
    } satisfies Partial<HttpErrorResponse>);
  });
});
