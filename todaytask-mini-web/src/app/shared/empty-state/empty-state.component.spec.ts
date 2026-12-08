import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EmptyStateComponent } from './empty-state.component';

describe('EmptyStateComponent', () => {
  let fixture: ComponentFixture<EmptyStateComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EmptyStateComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(EmptyStateComponent);
  });

  it('should display title, optional description, and emit actionClick', () => {
    const clicked: boolean[] = [];
    fixture.componentInstance.actionClick.subscribe(() => clicked.push(true));

    fixture.componentRef.setInput('title', 'ยังไม่มีงานในวันนี้ กด + เพื่อเพิ่มงาน');
    fixture.componentRef.setInput('description', 'เริ่มต้นสร้างรายการงานแรกของคุณ');
    fixture.componentRef.setInput('actionLabel', 'เพิ่มงาน');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.empty-state__title')?.textContent?.trim()).toBe(
      'ยังไม่มีงานในวันนี้ กด + เพื่อเพิ่มงาน',
    );
    expect(host.querySelector('.empty-state__description')?.textContent?.trim()).toBe(
      'เริ่มต้นสร้างรายการงานแรกของคุณ',
    );

    const button = host.querySelector('button');
    expect(button?.textContent).toContain('เพิ่มงาน');
    button?.click();
    expect(clicked).toHaveLength(1);
  });
});
