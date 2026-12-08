import { HttpClient, HttpContext, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom } from 'rxjs';
import {
  extractProblemMessage,
  problemDetailsInterceptor,
  SKIP_ERROR_SNACKBAR,
} from './problem-details.interceptor';

describe('problemDetailsInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let snackBarOpenSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    const snackBar = TestBed.inject(MatSnackBar);
    snackBarOpenSpy = vi.spyOn(snackBar, 'open').mockReturnValue({} as never);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should display ProblemDetails.detail in MatSnackBar on 500/404/general 409 and rethrow', async () => {
    const reqPromise = firstValueFrom(http.get('/api/tasks'));
    const req = httpMock.expectOne('/api/tasks');
    req.flush(
      { status: 500, title: 'เกิดข้อผิดพลาด', detail: 'ไม่สามารถติดต่อฐานข้อมูลได้ในขณะนี้' },
      { status: 500, statusText: 'Internal Server Error' },
    );

    await expect(reqPromise).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(snackBarOpenSpy).toHaveBeenCalledWith(
      'ไม่สามารถติดต่อฐานข้อมูลได้ในขณะนี้',
      'ปิด',
      { duration: 4000 },
    );
  });

  it('should NOT open MatSnackBar for 400/409 responses containing field-level errors', async () => {
    const reqPromise = firstValueFrom(http.post('/api/tasks', {}));
    const req = httpMock.expectOne('/api/tasks');
    req.flush(
      {
        status: 400,
        title: 'ข้อมูลไม่ถูกต้อง',
        detail: 'รวมเวลาทำงานรายวัน (15 ชม.) เกิน 14 ชั่วโมง ไม่สามารถบันทึกได้',
        errors: { duration: ['รวมเวลาทำงานรายวัน (15 ชม.) เกิน 14 ชั่วโมง ไม่สามารถบันทึกได้'] },
      },
      { status: 400, statusText: 'Bad Request' },
    );

    await expect(reqPromise).rejects.toMatchObject({ status: 400 });
    expect(snackBarOpenSpy).not.toHaveBeenCalled();
  });

  it('should suppress MatSnackBar when SKIP_ERROR_SNACKBAR context token is set', async () => {
    const reqPromise = firstValueFrom(
      http.get('/api/tasks', { context: new HttpContext().set(SKIP_ERROR_SNACKBAR, true) }),
    );
    const req = httpMock.expectOne('/api/tasks');
    req.flush({ status: 404, title: 'ไม่พบข้อมูล' }, { status: 404, statusText: 'Not Found' });

    await expect(reqPromise).rejects.toMatchObject({ status: 404 });
    expect(snackBarOpenSpy).not.toHaveBeenCalled();
  });

  it('extractProblemMessage should handle network errors (status 0) and status fallbacks', () => {
    expect(extractProblemMessage(new HttpErrorResponse({ status: 0 }))).toContain(
      'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้',
    );
    expect(extractProblemMessage(new HttpErrorResponse({ status: 404 }))).toBe('ไม่พบข้อมูลที่ต้องการ');
    expect(extractProblemMessage(new HttpErrorResponse({ status: 409 }))).toContain('ขัดกับกฎของระบบ');
    expect(extractProblemMessage(new HttpErrorResponse({ status: 500 }))).toContain(
      'เกิดข้อผิดพลาดจากระบบ',
    );
  });
});
