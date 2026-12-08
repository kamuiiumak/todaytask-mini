import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { ProblemDetails } from '../../core/models/common.model';

/** ต้องกรอกและห้ามเป็นช่องว่างล้วน */
export function trimmedRequired(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  return typeof value === 'string' && value.trim().length > 0 ? null : { required: true };
}

/** ความยาวขั้นต่ำ บังคับเฉพาะเมื่อมีการกรอก (ช่องว่างล้วนถือว่าไม่ได้กรอก) — ใช้กับ R4 */
export function optionalMinLength(min: number): ValidatorFn {
  return (control) => {
    const value = control.value;
    if (typeof value !== 'string') {
      return null;
    }
    const length = value.trim().length;
    return length > 0 && length < min
      ? { minlength: { requiredLength: min, actualLength: length } }
      : null;
  };
}

/** ค่าต้องเพิ่มทีละ step (เช่น 0.25) ไม่บังคับกรอก — ใช้กับ R5 (คิดเป็นหน่วย 1/100 กัน floating point) */
export function hoursStep(step: number): ValidatorFn {
  const stepHundredths = Math.round(step * 100);
  return (control) => {
    const value = control.value;
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const numeric = Number(value);
    if (Number.isNaN(numeric)) {
      return { step: { step } };
    }
    return Math.round(numeric * 100) % stepHundredths === 0 ? null : { step: { step } };
  };
}

/** วันที่ต้องไม่ก่อน min (เทียบเฉพาะวัน) — ใช้กับ R6 */
export function notBeforeDate(min: Date): ValidatorFn {
  const minTime = startOfDay(min).getTime();
  return (control) => {
    const value = control.value;
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
      return null;
    }
    return startOfDay(value).getTime() < minTime ? { backdate: true } : null;
  };
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Date (เวลาท้องถิ่น) -> yyyy-MM-dd */
export function toIsoDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** yyyy-MM-dd -> Date (เวลาท้องถิ่น 00:00) */
export function fromIsoDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** วันที่ย้อนหลังได้ไกลสุดตาม R6 */
export function earliestAllowedDate(backdateLimitDays: number, today: Date = new Date()): Date {
  const base = startOfDay(today);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() - backdateLimitDays);
}

/**
 * ล้าง error ที่มาจาก server (serverError) ก่อนตรวจฟอร์มซ้ำ
 * เพราะ error ที่ set ด้วยมือจะค้างอยู่จนกว่าช่องนั้นจะถูกแก้ไข ทำให้ผู้ใช้แก้ช่องอื่นแล้วกดบันทึกไม่ได้
 */
export function clearServerErrors(controls: Record<string, AbstractControl>): void {
  for (const control of Object.values(controls)) {
    if (control.errors?.['serverError']) {
      control.updateValueAndValidity({ emitEvent: false });
    }
  }
}

function lowerFirst(text: string): string {
  return text.length > 0 ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/**
 * แมป ProblemDetails.errors ของ HTTP 400/409 ไปแสดงใต้ฟิลด์ที่ key ตรงกัน
 * (รองรับ key แบบ PascalCase จาก ASP.NET เช่น "Duration" -> "duration")
 *
 * @returns ข้อความ error ทั่วไปเมื่อไม่มีฟิลด์ใดตรง key (ให้แสดงเป็น banner) หรือ null ถ้าแมปลงฟิลด์ได้แล้ว
 */
export function applyProblemErrors(
  err: unknown,
  controls: Record<string, AbstractControl>,
  fallbackMessage: string,
): string | null {
  if (!(err instanceof HttpErrorResponse)) {
    return fallbackMessage;
  }

  const problem = err.error as ProblemDetails | undefined;
  let mapped = false;

  for (const [key, messages] of Object.entries(problem?.errors ?? {})) {
    const control = controls[key] ?? controls[lowerFirst(key)];
    const message = messages?.[0];
    if (control && message) {
      control.setErrors({ ...(control.errors ?? {}), serverError: message });
      control.markAsTouched();
      mapped = true;
    }
  }

  if (mapped) {
    return null;
  }
  return problem?.detail ?? problem?.title ?? fallbackMessage;
}
