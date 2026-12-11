import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { USE_MOCK_DATA } from '../../../core/api/api.tokens';
import { MockDataStore } from '../../../core/api/mock-data.store';
import { ProjectDto } from '../../../core/models/project.model';
import { ProjectDialogComponent, ProjectDialogData } from './project-dialog.component';

describe('ProjectDialogComponent', () => {
  let closeSpy: ReturnType<typeof vi.fn>;
  let store: MockDataStore;

  async function setupDialog(data: ProjectDialogData) {
    closeSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [ProjectDialogComponent],
      providers: [
        provideHttpClient(),
        { provide: USE_MOCK_DATA, useValue: true },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: closeSpy } },
      ],
    }).compileComponents();

    store = TestBed.inject(MockDataStore);
    store.reset('2026-12-02');

    const fixture = TestBed.createComponent(ProjectDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  function submitForm(host: HTMLElement): void {
    const form = host.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  it('should auto-uppercase project code and validate regex P1', async () => {
    const fixture = await setupDialog({ mode: 'create' });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const codeInput = host.querySelector('input[formControlName="code"]') as HTMLInputElement;

    codeInput.value = 'bt-crm';
    codeInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(component.form.controls.code.value).toBe('BT-CRM');
    expect(component.form.controls.code.valid).toBe(true);

    component.form.controls.code.setValue('bad code!');
    expect(component.form.controls.code.hasError('pattern')).toBe(true);

    component.form.controls.code.setValue('A'.repeat(21));
    expect(component.form.controls.code.hasError('maxlength')).toBe(true);
  });

  it('should display 409 duplicate code error under code field and keep dialog open', async () => {
    const fixture = await setupDialog({ mode: 'create' });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    component.form.patchValue({
      code: 'bt-hrms',
      name: 'ซ้ำกับรหัสเดิม',
      color: '#2563eb',
      status: 'active',
    });
    fixture.detectChanges();

    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).not.toHaveBeenCalled();
    expect(component.form.controls.code.hasError('serverError')).toBe(true);
    expect(host.textContent).toContain('รหัสโครงการนี้ถูกใช้งานแล้ว');
  });

  it('should create project and close dialog with saved ProjectDto', async () => {
    const fixture = await setupDialog({ mode: 'create' });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    component.form.patchValue({
      code: 'bt-crm',
      name: 'ระบบลูกค้าสัมพันธ์',
      color: '#7c3aed',
      status: 'active',
    });
    fixture.detectChanges();

    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'BT-CRM',
        name: 'ระบบลูกค้าสัมพันธ์',
        status: 'active',
      }),
    );
  });

  it('should prefill form in edit mode and save changes', async () => {
    const existing: ProjectDto = {
      id: 'proj-1',
      code: 'BT-HRMS',
      name: 'ระบบบริหารงานบุคคล',
      color: '#2563eb',
      status: 'active',
      taskCount: 5,
      totalHours: 10.5,
    };
    const fixture = await setupDialog({ mode: 'edit', project: existing });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(component.form.controls.code.value).toBe('BT-HRMS');
    expect(component.form.controls.name.value).toBe('ระบบบริหารงานบุคคล');

    component.form.controls.name.setValue('ระบบบริหารงานบุคคล v2');
    fixture.detectChanges();

    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'proj-1',
        name: 'ระบบบริหารงานบุคคล v2',
      }),
    );
  });
});
