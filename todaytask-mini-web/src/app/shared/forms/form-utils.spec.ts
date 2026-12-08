import { HttpErrorResponse } from '@angular/common/http';
import { FormControl } from '@angular/forms';
import {
  applyProblemErrors,
  clearServerErrors,
  earliestAllowedDate,
  fromIsoDate,
  hoursStep,
  notBeforeDate,
  optionalMinLength,
  toIsoDate,
  trimmedRequired,
} from './form-utils';

function problem(status: number, errors?: Record<string, string[]>, detail?: string) {
  return new HttpErrorResponse({
    status,
    error: { status, title: 'Problem', detail, errors },
  });
}

describe('form-utils validators', () => {
  it('trimmedRequired should reject empty and whitespace-only strings (R1)', () => {
    expect(trimmedRequired(new FormControl(''))).toEqual({ required: true });
    expect(trimmedRequired(new FormControl('   '))).toEqual({ required: true });
    expect(trimmedRequired(new FormControl(' งาน '))).toBeNull();
  });

  it('optionalMinLength should only apply when something is typed (R4)', () => {
    const validator = optionalMinLength(15);
    expect(validator(new FormControl(''))).toBeNull();
    expect(validator(new FormControl('     '))).toBeNull();
    expect(validator(new FormControl('สั้นไป'))).toEqual({
      minlength: { requiredLength: 15, actualLength: 6 },
    });
    expect(validator(new FormControl('ข'.repeat(15)))).toBeNull();
  });

  it('hoursStep should accept multiples of 0.25 only and ignore empty values (R5)', () => {
    const validator = hoursStep(0.25);
    expect(validator(new FormControl(null))).toBeNull();
    expect(validator(new FormControl(0.25))).toBeNull();
    expect(validator(new FormControl(1.75))).toBeNull();
    expect(validator(new FormControl(8))).toBeNull();
    expect(validator(new FormControl(0.3))).toEqual({ step: { step: 0.25 } });
    expect(validator(new FormControl(1.1))).toEqual({ step: { step: 0.25 } });
  });

  it('notBeforeDate should block dates older than the limit but allow the boundary day (R6)', () => {
    const today = new Date(2026, 11, 2);
    const limit = earliestAllowedDate(5, today); // 2026-11-27
    const validator = notBeforeDate(limit);

    expect(toIsoDate(limit)).toBe('2026-11-27');
    expect(validator(new FormControl(new Date(2026, 10, 27, 15, 30)))).toBeNull();
    expect(validator(new FormControl(new Date(2026, 10, 26)))).toEqual({ backdate: true });
    expect(validator(new FormControl(null))).toBeNull();
  });

  it('should convert between yyyy-MM-dd and local Date without shifting the day', () => {
    const date = fromIsoDate('2026-12-02');
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(11);
    expect(date.getDate()).toBe(2);
    expect(toIsoDate(date)).toBe('2026-12-02');
  });
});

describe('applyProblemErrors', () => {
  it('should map 400 errors to the matching control (including PascalCase keys) and return null', () => {
    const duration = new FormControl(1);
    const title = new FormControl('x');

    const result = applyProblemErrors(
      problem(400, { Duration: ['รวมเวลาทำงานรายวัน (15 ชม.) เกิน 14 ชั่วโมง ไม่สามารถบันทึกได้'] }),
      { duration, title },
      'fallback',
    );

    expect(result).toBeNull();
    expect(duration.errors?.['serverError']).toBe(
      'รวมเวลาทำงานรายวัน (15 ชม.) เกิน 14 ชั่วโมง ไม่สามารถบันทึกได้',
    );
    expect(duration.touched).toBe(true);
    expect(title.errors).toBeNull();
  });

  it('should return a general message when no field matches the error keys', () => {
    const title = new FormControl('x');

    expect(
      applyProblemErrors(problem(400, { unknown: ['x'] }, 'รายละเอียด'), { title }, 'fallback'),
    ).toBe('รายละเอียด');
    expect(applyProblemErrors(problem(500), { title }, 'fallback')).toBe('Problem');
    expect(applyProblemErrors(new Error('boom'), { title }, 'fallback')).toBe('fallback');
  });

  it('clearServerErrors should drop stale server errors so other fields can be fixed', () => {
    const duration = new FormControl(2);
    applyProblemErrors(problem(400, { duration: ['เกินกำหนด'] }), { duration }, 'fallback');
    expect(duration.invalid).toBe(true);

    clearServerErrors({ duration });
    expect(duration.valid).toBe(true);
  });
});
