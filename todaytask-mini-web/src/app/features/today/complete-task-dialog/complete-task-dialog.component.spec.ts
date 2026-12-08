import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { USE_MOCK_DATA } from '../../../core/api/api.tokens';
import { MockDataStore } from '../../../core/api/mock-data.store';
import { getTodayIsoDate } from '../../../core/config/task-rules';
import { TaskDto } from '../../../core/models/task.model';
import {
  CompleteTaskDialogComponent,
  CompleteTaskDialogData,
} from './complete-task-dialog.component';

describe('CompleteTaskDialogComponent', () => {
  const today = getTodayIsoDate();
  let closeSpy: ReturnType<typeof vi.fn>;
  let store: MockDataStore;

  const openTask: TaskDto = {
    id: 'task-3',
    title: 'วางแผน sprint',
    description: null,
    taskDate: today,
    duration: 2,
    status: 'active',
    completedAt: null,
    project: { id: 'proj-2', code: 'BT-TASK', name: 'ระบบจัดการงานประจำวัน', color: '#16a34a' },
    category: { id: 'cat-3', nameTh: 'วางแผน', nameEn: 'Planning' },
  };

  async function setupDialog(data: CompleteTaskDialogData = { task: openTask }) {
    closeSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [CompleteTaskDialogComponent],
      providers: [
        provideHttpClient(),
        { provide: USE_MOCK_DATA, useValue: true },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: closeSpy } },
      ],
    }).compileComponents();

    store = TestBed.inject(MockDataStore);
    store.reset(today);

    const fixture = TestBed.createComponent(CompleteTaskDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  function submitForm(host: HTMLElement): void {
    const form = host.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  it('should prefill duration with existing task duration and validate R5', async () => {
    const fixture = await setupDialog();
    const { form } = fixture.componentInstance;

    expect(form.controls.duration.value).toBe(2);

    form.controls.duration.setValue(null);
    expect(form.controls.duration.hasError('required')).toBe(true);

    form.controls.duration.setValue(0.1);
    expect(form.controls.duration.hasError('min')).toBe(true);

    form.controls.duration.setValue(1.1);
    expect(form.controls.duration.hasError('step')).toBe(true);
  });

  it('should show 400 R8 error under duration when exceeding 14 hours/day', async () => {
    const fixture = await setupDialog();
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    // วันนี้มี 9 ชม. (รวม task-3 = 2 ชม., อื่นๆ = 7 ชม.) -> กรอก 8 ชม. รวมเป็น 15 > 14
    component.form.controls.duration.setValue(8);
    fixture.detectChanges();

    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).not.toHaveBeenCalled();
    expect(component.form.controls.duration.errors?.['serverError']).toContain('14');
    expect(host.textContent).toContain('14');
  });

  it('should complete task and close dialog with completed TaskDto', async () => {
    const fixture = await setupDialog();
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    component.form.controls.duration.setValue(2.5);
    fixture.detectChanges();

    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'task-3',
        status: 'completed',
        duration: 2.5,
      }),
    );
  });
});
