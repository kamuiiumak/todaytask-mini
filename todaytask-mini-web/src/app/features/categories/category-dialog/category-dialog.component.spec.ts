import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { USE_MOCK_DATA } from '../../../core/api/api.tokens';
import { MockDataStore } from '../../../core/api/mock-data.store';
import { CategoryDto } from '../../../core/models/category.model';
import { CategoryDialogComponent, CategoryDialogData } from './category-dialog.component';

describe('CategoryDialogComponent', () => {
  let closeSpy: ReturnType<typeof vi.fn>;

  async function setupDialog(data: CategoryDialogData) {
    closeSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [CategoryDialogComponent],
      providers: [
        provideHttpClient(),
        { provide: USE_MOCK_DATA, useValue: true },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: closeSpy } },
      ],
    }).compileComponents();

    TestBed.inject(MockDataStore).reset('2026-12-02');

    const fixture = TestBed.createComponent(CategoryDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  function submitForm(host: HTMLElement): void {
    const form = host.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  it('should require both Thai and English names (C1), including whitespace-only values', async () => {
    const fixture = await setupDialog({ mode: 'create' });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    component.form.patchValue({ nameTh: '   ', nameEn: '' });
    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).not.toHaveBeenCalled();
    expect(component.form.controls.nameTh.hasError('required')).toBe(true);
    expect(component.form.controls.nameEn.hasError('required')).toBe(true);
    expect(host.textContent).toContain('กรุณาระบุชื่อหมวดหมู่ภาษาไทย');
    expect(host.textContent).toContain('กรุณาระบุชื่อหมวดหมู่ภาษาอังกฤษ');
  });

  it('should show 409 duplicate name errors under the matching fields (C1)', async () => {
    const fixture = await setupDialog({ mode: 'create' });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    component.form.patchValue({ nameTh: 'ประชุม', nameEn: 'Meeting' });
    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).not.toHaveBeenCalled();
    expect(component.form.controls.nameTh.hasError('serverError')).toBe(true);
    expect(component.form.controls.nameEn.hasError('serverError')).toBe(true);
    expect(host.textContent).toContain('ชื่อภาษาไทยนี้มีอยู่ในระบบแล้ว');
    expect(host.textContent).toContain('ชื่อภาษาอังกฤษนี้มีอยู่ในระบบแล้ว');
  });

  it('should create an active category and close the dialog with the saved DTO', async () => {
    const fixture = await setupDialog({ mode: 'create' });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    component.form.patchValue({ nameTh: '  ติดตามผล  ', nameEn: ' Follow-up ' });
    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledWith(
      expect.objectContaining({ nameTh: 'ติดตามผล', nameEn: 'Follow-up', isActive: true }),
    );
  });

  it('should prefill in edit mode and keep the existing active flag when saving', async () => {
    const existing: CategoryDto = {
      id: 'cat-4',
      nameTh: 'งานธุรการ',
      nameEn: 'Admin',
      isActive: false,
      taskCount: 0,
    };
    const fixture = await setupDialog({ mode: 'edit', category: existing });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(component.form.controls.nameTh.value).toBe('งานธุรการ');
    expect(component.form.controls.nameEn.value).toBe('Admin');

    component.form.controls.nameEn.setValue('Administration');
    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'cat-4', nameEn: 'Administration', isActive: false }),
    );
  });
});
