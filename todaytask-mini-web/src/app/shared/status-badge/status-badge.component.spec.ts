import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TaskStatus } from '../../core/models/task.model';
import { StatusBadgeComponent } from './status-badge.component';

describe('StatusBadgeComponent', () => {
  let fixture: ComponentFixture<StatusBadgeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StatusBadgeComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(StatusBadgeComponent);
  });

  it.each<{ status: TaskStatus; expectedLabel: string; expectedToneClass: string }>([
    {
      status: 'closed_without_work',
      expectedLabel: 'ปิดโดยไม่ได้ทำ',
      expectedToneClass: 'status-badge--neutral',
    },
    {
      status: 'completed',
      expectedLabel: 'เสร็จแล้ว',
      expectedToneClass: 'status-badge--success',
    },
    {
      status: 'pending',
      expectedLabel: 'ค้าง',
      expectedToneClass: 'status-badge--warning',
    },
    {
      status: 'active',
      expectedLabel: 'กำลังทำ',
      expectedToneClass: 'status-badge--info',
    },
  ])(
    'should render Thai label "$expectedLabel" for status "$status"',
    ({ status, expectedLabel, expectedToneClass }) => {
      fixture.componentRef.setInput('status', status);
      fixture.detectChanges();

      const badge = (fixture.nativeElement as HTMLElement).querySelector('.status-badge');
      expect(badge?.textContent?.trim()).toBe(expectedLabel);
      expect(badge?.getAttribute('data-status')).toBe(status);
      expect(badge?.classList.contains(expectedToneClass)).toBe(true);
    },
  );
});
