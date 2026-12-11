import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { USE_MOCK_DATA } from '../../core/api/api.tokens';
import { MockDataStore } from '../../core/api/mock-data.store';
import { ProjectService } from '../../core/api/project.service';
import { ProjectDto } from '../../core/models/project.model';
import { ProjectsPage } from './projects.page';

describe('ProjectsPage', () => {
  let store: MockDataStore;
  let projectService: ProjectService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectsPage],
      providers: [provideHttpClient(), { provide: USE_MOCK_DATA, useValue: true }],
    }).compileComponents();

    store = TestBed.inject(MockDataStore);
    store.reset('2026-12-02');
    projectService = TestBed.inject(ProjectService);
  });

  it('should render 3 seeded projects in table without any delete button (P3)', () => {
    const fixture = TestBed.createComponent(ProjectsPage);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const rows = host.querySelectorAll('tr[mat-row]');
    expect(rows).toHaveLength(3);
    expect(host.textContent).toContain('BT-HRMS');
    expect(host.textContent).toContain('BT-TASK');
    expect(host.textContent).toContain('BT-OLD');

    const buttons = Array.from(host.querySelectorAll('button'));
    const hasDeleteButton = buttons.some(
      (btn) => btn.textContent?.includes('delete') || btn.getAttribute('aria-label')?.includes('ลบ'),
    );
    expect(hasDeleteButton).toBe(false);
  });

  it('should filter projects by status toggle', () => {
    const fixture = TestBed.createComponent(ProjectsPage);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const toggles = Array.from(host.querySelectorAll('mat-button-toggle'));
    const completedToggle = toggles.find((t) => t.textContent?.includes('completed'));
    const completedBtn = completedToggle?.querySelector('button') as HTMLButtonElement | null;

    expect(completedBtn).not.toBeNull();
    completedBtn?.click();
    fixture.detectChanges();

    const rows = host.querySelectorAll('tr[mat-row]');
    expect(rows).toHaveLength(1);
    expect(host.textContent).toContain('BT-OLD');
    expect(host.textContent).not.toContain('BT-HRMS');
  });

  it('should show loading state then empty state when no projects match', () => {
    const pending$ = new Subject<ProjectDto[]>();
    vi.spyOn(projectService, 'getProjects').mockReturnValue(pending$.asObservable());

    const fixture = TestBed.createComponent(ProjectsPage);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('mat-spinner')).not.toBeNull();
    expect(host.textContent).toContain('กำลังโหลดข้อมูลโครงการ...');

    pending$.next([]);
    pending$.complete();
    fixture.detectChanges();

    expect(host.querySelector('mat-spinner')).toBeNull();
    expect(host.querySelector('app-empty-state')).not.toBeNull();
    expect(host.textContent).toContain('ยังไม่มีโครงการในระบบ');
  });

  it('should show error state and retry when loading fails', () => {
    const getProjectsSpy = vi
      .spyOn(projectService, 'getProjects')
      .mockReturnValueOnce(throwError(() => new Error('API Error')))
      .mockReturnValueOnce(of([]));

    const fixture = TestBed.createComponent(ProjectsPage);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.projects-page__error')).not.toBeNull();
    expect(host.textContent).toContain('ไม่สามารถโหลดรายการโครงการได้');

    const retryBtn = host.querySelector('.projects-page__error button') as HTMLButtonElement;
    retryBtn.click();
    fixture.detectChanges();

    expect(getProjectsSpy).toHaveBeenCalledTimes(2);
    expect(host.querySelector('app-empty-state')).not.toBeNull();
  });
});
