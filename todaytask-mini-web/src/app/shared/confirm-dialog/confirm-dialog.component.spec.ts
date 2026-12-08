import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ConfirmDialogComponent, ConfirmDialogData } from './confirm-dialog.component';

describe('ConfirmDialogComponent', () => {
  it('should render title, message, and custom button labels', async () => {
    const dialogData: ConfirmDialogData = {
      title: 'ยืนยันการลบหมวดหมู่',
      message: 'ต้องการลบหมวดหมู่นี้ใช่หรือไม่?',
      confirmText: 'ลบ',
      cancelText: 'ยกเลิก',
      destructive: true,
      icon: 'delete_outline',
    };

    await TestBed.configureTestingModule({
      imports: [ConfirmDialogComponent],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: dialogData },
        { provide: MatDialogRef, useValue: { close: () => undefined } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ConfirmDialogComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('ยืนยันการลบหมวดหมู่');
    expect(host.textContent).toContain('ต้องการลบหมวดหมู่นี้ใช่หรือไม่?');
    expect(host.textContent).toContain('ลบ');
    expect(host.textContent).toContain('ยกเลิก');
  });
});
