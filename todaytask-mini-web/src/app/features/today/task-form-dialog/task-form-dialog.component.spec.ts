import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { USE_MOCK_DATA } from '../../../core/api/api.tokens';
import { CategoryService } from '../../../core/api/category.service';
import { MockDataStore, shiftIsoDate } from '../../../core/api/mock-data.store';
import { ProjectService } from '../../../core/api/project.service';
import { getTodayIsoDate } from '../../../core/config/task-rules';
import { TaskDto } from '../../../core/models/task.model';
import { fromIsoDate, toIsoDate } from '../../../shared/forms/form-utils';
import { TaskFormDialogComponent, TaskFormDialogData } from './task-form-dialog.component';

describe('TaskFormDialogComponent', () => {
  const today = getTodayIsoDate();
  let closeSpy: ReturnType<typeof vi.fn>;
  let store: MockDataStore;

  async function setupDialog(data: TaskFormDialogData) {
    closeSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [TaskFormDialogComponent],
      providers: [
        provideHttpClient(),
        { provide: USE_MOCK_DATA, useValue: true },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: closeSpy } },
      ],
    }).compileComponents();

    store = TestBed.inject(MockDataStore);
    store.reset(today);

    const projectSpy = vi.spyOn(TestBed.inject(ProjectService), 'getActiveProjects');
    const categorySpy = vi.spyOn(TestBed.inject(CategoryService), 'getActiveCategories');

    const fixture = TestBed.createComponent(TaskFormDialogComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return { fixture, projectSpy, categorySpy };
  }

  function submitForm(host: HTMLElement): void {
    const form = host.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  it('should load active projects (R2), active categories (R3), and default taskDate (R6)', async () => {
    const { fixture, projectSpy, categorySpy } = await setupDialog({
      mode: 'create',
      defaultDate: today,
    });
    const component = fixture.componentInstance;

    expect(projectSpy).toHaveBeenCalledTimes(1);
    expect(categorySpy).toHaveBeenCalledTimes(1);
    expect(toIsoDate(component.form.controls.taskDate.value!)).toBe(today);
  });

  it('should validate R1 (title), R4 (description), R5 (duration), and R6 (backdate limit)', async () => {
    const { fixture } = await setupDialog({ mode: 'create', defaultDate: today });
    const { form } = fixture.componentInstance;

    // R1: title required & max 255
    form.controls.title.setValue('   ');
    expect(form.controls.title.hasError('required')).toBe(true);
    form.controls.title.setValue('ก'.repeat(256));
    expect(form.controls.title.hasError('maxlength')).toBe(true);
    form.controls.title.setValue('งานทดสอบ');
    expect(form.controls.title.valid).toBe(true);

    // R4: description optional, min 15 chars when filled
    form.controls.description.setValue('');
    expect(form.controls.description.valid).toBe(true);
    form.controls.description.setValue('สั้นเกินไป');
    expect(form.controls.description.hasError('minlength')).toBe(true);
    form.controls.description.setValue('ข'.repeat(15));
    expect(form.controls.description.valid).toBe(true);

    // R5: duration optional, min 0.25, step 0.25
    form.controls.duration.setValue(null);
    expect(form.controls.duration.valid).toBe(true);
    form.controls.duration.setValue(0.1);
    expect(form.controls.duration.hasError('min')).toBe(true);
    form.controls.duration.setValue(0.3);
    expect(form.controls.duration.hasError('step')).toBe(true);
    form.controls.duration.setValue(0.75);
    expect(form.controls.duration.valid).toBe(true);

    // R6: backdate max 5 days
    form.controls.taskDate.setValue(fromIsoDate(shiftIsoDate(today, -6)));
    expect(form.controls.taskDate.hasError('backdate')).toBe(true);
    form.controls.taskDate.setValue(fromIsoDate(shiftIsoDate(today, -5)));
    expect(form.controls.taskDate.valid).toBe(true);
  });

  it('should map 400 ProblemDetails R8 error under duration field and keep dialog open', async () => {
    const { fixture } = await setupDialog({ mode: 'create', defaultDate: today });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    // seed วันนี้มี 9 ชม. แล้ว เพิ่มอีก 6 ชม. = 15 > 14 (R8)
    component.form.patchValue({
      title: 'งานเกินโควต้ารายวัน',
      projectId: 'proj-1',
      categoryId: 'cat-2',
      taskDate: fromIsoDate(today),
      duration: 6,
    });
    fixture.detectChanges();

    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).not.toHaveBeenCalled();
    expect(component.form.controls.duration.errors?.['serverError']).toContain('14');
    expect(host.textContent).toContain('14');
  });

  it('should create task and close dialog with saved TaskDto', async () => {
    const { fixture } = await setupDialog({ mode: 'create', defaultDate: today });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    component.form.patchValue({
      title: 'เพิ่มงานทดสอบ',
      projectId: 'proj-1',
      categoryId: 'cat-1',
      taskDate: fromIsoDate(today),
      duration: 0.5,
      description: 'รายละเอียดการทำงานครบสิบห้าตัวอักษร',
    });
    fixture.detectChanges();

    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'เพิ่มงานทดสอบ',
        duration: 0.5,
        project: expect.objectContaining({ id: 'proj-1' }),
      }),
    );
  });

  it('should prefill task in edit mode and save changes', async () => {
    const existing: TaskDto = {
      id: 'task-1',
      title: 'ประชุม daily standup',
      description: 'อัปเดตความคืบหน้าประจำวันกับทีมพัฒนา',
      taskDate: today,
      duration: 0.5,
      status: 'active',
      completedAt: null,
      project: { id: 'proj-1', code: 'BT-HRMS', name: 'ระบบบริหารงานบุคคล', color: '#28376E' },
      category: { id: 'cat-1', nameTh: 'ประชุม', nameEn: 'Meeting' },
    };

    const { fixture } = await setupDialog({
      mode: 'edit',
      defaultDate: today,
      task: existing,
    });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(component.form.controls.title.value).toBe('ประชุม daily standup');

    component.form.controls.title.setValue('ประชุม daily standup (อัปเดต)');
    fixture.detectChanges();

    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'task-1',
        title: 'ประชุม daily standup (อัปเดต)',
      }),
    );
  });

  it('should show orange R7 soft warning when projected daily hours exceed 9 without blocking submit', async () => {
    const { fixture } = await setupDialog({ mode: 'create', defaultDate: today });
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('.task-dialog__soft-warning')).toBeNull();

    // seed วันนี้มี 9 ชม. -> กรอกเพิ่ม 0.5 ชม. = 9.5 ชม. (เกิน 9 แต่ไม่เกิน 14)
    component.form.patchValue({
      title: 'งานเตือนสีส้มตาม R7',
      projectId: 'proj-1',
      categoryId: 'cat-1',
      taskDate: fromIsoDate(today),
      duration: 0.5,
    });
    fixture.detectChanges();

    const warning = host.querySelector('.task-dialog__soft-warning');
    expect(warning).not.toBeNull();
    expect(warning?.textContent).toContain('9.5');
    expect(warning?.textContent).toContain('9');
    expect(component.form.valid).toBe(true);

    // ถ้าเกิน 14 ชม. จะไม่แสดงเป็น soft warning (ไปติด R8 แทน)
    component.form.controls.duration.setValue(6);
    fixture.detectChanges();
    expect(host.querySelector('.task-dialog__soft-warning')).toBeNull();

    // กลับมาที่ 0.5 ชม. แล้วยืนยันว่ายังบันทึกผ่านได้จริง
    component.form.controls.duration.setValue(0.5);
    fixture.detectChanges();
    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'งานเตือนสีส้มตาม R7',
        duration: 0.5,
      }),
    );
  });
});
