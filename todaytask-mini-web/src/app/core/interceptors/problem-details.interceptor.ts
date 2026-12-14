import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';
import { ProblemDetails } from '../models/common.model';

/**
 * ใช้กำหนดใน HttpContext เมื่อต้องการปิดการแสดง MatSnackBar อัตโนมัติจาก interceptor
 */
export const SKIP_ERROR_SNACKBAR = new HttpContextToken<boolean>(() => false);

function isProblemDetails(value: unknown): value is Partial<ProblemDetails> {
  return typeof value === 'object' && value !== null;
}

function hasFieldErrors(problem: Partial<ProblemDetails>): boolean {
  if (!problem.errors || typeof problem.errors !== 'object') {
    return false;
  }
  return Object.values(problem.errors).some((messages) => Array.isArray(messages) && messages.length > 0);
}

function firstFieldErrorMessage(problem: Partial<ProblemDetails>): string | undefined {
  if (!problem.errors || typeof problem.errors !== 'object') {
    return undefined;
  }
  for (const messages of Object.values(problem.errors)) {
    const first = messages?.[0]?.trim();
    if (first) {
      return first;
    }
  }
  return undefined;
}

/**
 * แปลง HttpErrorResponse (RFC 7807 / ProblemDetails) เป็นข้อความภาษาไทยที่พร้อมแสดงให้ผู้ใช้
 */
export function extractProblemMessage(error: HttpErrorResponse): string {
  if (error.status === 0) {
    return 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบการเชื่อมต่อ';
  }

  if (isProblemDetails(error.error)) {
    const detail = error.error.detail?.trim();
    if (detail) {
      return detail;
    }

    const fieldError = firstFieldErrorMessage(error.error);
    if (fieldError) {
      return fieldError;
    }

    const title = error.error.title?.trim();
    if (title) {
      return title;
    }
  }

  switch (error.status) {
    case 400:
      return 'ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง';
    case 401:
      return 'กรุณาเข้าสู่ระบบก่อนใช้งาน';
    case 403:
      return 'คุณไม่มีสิทธิ์ดำเนินการในส่วนนี้';
    case 404:
      return 'ไม่พบข้อมูลที่ต้องการ';
    case 409:
      return 'ไม่สามารถดำเนินการได้เนื่องจากขัดกับกฎของระบบ';
    case 429:
      return 'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง';
    default:
      return error.status >= 500
        ? 'เกิดข้อผิดพลาดจากระบบ กรุณาลองใหม่อีกครั้ง'
        : 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบ';
  }
}

/**
 * อ่าน HTTP status code จาก error (รองรับทั้ง HttpErrorResponse และออบเจ็กต์ที่มี status)
 */
export function getHttpErrorStatus(err: unknown): number | null {
  if (err instanceof HttpErrorResponse) {
    return err.status;
  }
  if (typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number') {
    return err.status;
  }
  return null;
}

/**
 * แปลง error จาก HttpClient หรือ ProblemDetails เป็นข้อความภาษาไทยโดยไม่อ่าน .message ของ HttpErrorResponse
 */
export function resolveProblemMessage(
  err: unknown,
  fallback = 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง',
): string {
  if (err instanceof HttpErrorResponse) {
    return extractProblemMessage(err);
  }

  if (typeof err === 'object' && err !== null) {
    if (
      'error' in err &&
      isProblemDetails(err.error) &&
      typeof err.error.detail === 'string' &&
      err.error.detail.trim()
    ) {
      return err.error.detail.trim();
    }
    if ('detail' in err && typeof err.detail === 'string' && err.detail.trim()) {
      return err.detail.trim();
    }
  }

  return fallback;
}

/**
 * HTTP Interceptor แปลง ProblemDetails เป็นข้อความแจ้งเตือนผ่าน MatSnackBar
 * ยกเว้น error ระดับฟิลด์ (400/409 ที่มี errors) ที่ฟอร์มรับไปแสดงใต้ช่องกรอกเอง
 */
export const problemDetailsInterceptor: HttpInterceptorFn = (req, next) => {
  const snackBar = inject(MatSnackBar);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && !req.context.get(SKIP_ERROR_SNACKBAR)) {
        const isInlineFormError =
          (error.status === 400 || error.status === 409) &&
          isProblemDetails(error.error) &&
          hasFieldErrors(error.error);

        if (!isInlineFormError) {
          snackBar.open(extractProblemMessage(error), 'ปิด', { duration: 4000 });
        }
      }

      return throwError(() => error);
    }),
  );
};
