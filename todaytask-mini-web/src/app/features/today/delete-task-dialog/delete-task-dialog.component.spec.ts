import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { USE_MOCK_DATA } from '../../../core/api/api.tokens';
import { MockDataStore } from '../../../core/api/mock-data.store';
import { TaskService } from '../../../core/api/task.service';
import { getTodayIsoDate } from '../../../core/config/task-rules';
import { TaskDto } from '../../../core/models/task.model';
import { DeleteTaskDialogComponent, DeleteTaskDialogData } from './delete-task-dialog.component';

describe('DeleteTaskDialogComponent', () => {
  const today = getTodayIsoDate();
  let closeSpy: ReturnType<typeof vi.fn>;
  let store: MockDataStore;

  const targetTask: TaskDto = {
    id: 'task-1',
    title: 'ประชุม daily standup',
    description: null,
    taskDate: today,
    duration: 0.5,
    status: 'active',
    completedAt: null,
    project: { id: 'proj-1', code: 'BT-HRMS', name: 'ระบบบริหารงานบุคคล', color: '#28376E' },
    category: { id: 'cat-1', nameTh: 'ประชุม', nameEn: 'Meeting' },
  };

  async function setupDialog(data: DeleteTaskDialogData = { task: targetTask }) {
    closeSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [DeleteTaskDialogComponent],
      providers: [
        provideHttpClient(),
        { provide: USE_MOCK_DATA, useValue: true },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: closeSpy } },
      ],
    }).compileComponents();

    store = TestBed.inject(MockDataStore);
    store.reset(today);

    const fixture = TestBed.createComponent(DeleteTaskDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  function submitForm(host: HTMLElement): void {
    const form = host.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  it('should require reason with at least 10 non-whitespace characters (R10)', async () => {
    const fixture = await setupDialog();
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    component.form.controls.reason.setValue('   ');
    submitForm(host);
    fixture.detectChanges();
    expect(closeSpy).not.toHaveBeenCalled();
    expect(component.form.controls.reason.hasError('required')).toBe(true);

    component.form.controls.reason.setValue('สั้นไป');
    submitForm(host);
    fixture.detectChanges();
    expect(closeSpy).not.toHaveBeenCalled();
    expect(component.form.controls.reason.hasError('minlength')).toBe(true);
    expect(host.textContent).toContain('อย่างน้อย 10 ตัวอักษร');
  });

  it('should soft-delete task (R11) and close dialog with true', async () => {
    const fixture = await setupDialog();
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const taskService = TestBed.inject(TaskService);

    component.form.controls.reason.setValue('ยกเลิกการประชุมเนื่องจากเลื่อนกำหนด');
    fixture.detectChanges();

    submitForm(host);
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledWith(true);

    const daily = await firstValueFrom(taskService.getTasksByDate(today));
    expect(daily.items.some((t) => t.id === 'task-1')).toBe(false);
  });
});
