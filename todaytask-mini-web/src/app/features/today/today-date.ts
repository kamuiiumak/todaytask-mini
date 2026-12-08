const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseParts(iso: string): [number, number, number] {
  const [year, month, day] = iso.split('-').map(Number);
  return [year, month, day];
}

/** ตรวจว่าเป็นวันที่รูปแบบ yyyy-MM-dd และเป็นวันที่ที่มีอยู่จริง (เช่น 2026-02-30 ไม่ผ่าน) */
export function isValidIsoDate(value: string | null | undefined): value is string {
  if (!value || !ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const [year, month, day] = parseParts(value);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** บวก/ลบจำนวนวันจากวันที่ yyyy-MM-dd โดยไม่ผูกกับ timezone */
export function addDaysIso(iso: string, deltaDays: number): string {
  const [year, month, day] = parseParts(iso);
  return new Date(Date.UTC(year, month - 1, day + deltaDays)).toISOString().slice(0, 10);
}

const thaiDateFormatter = new Intl.DateTimeFormat('th-TH-u-ca-buddhist', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** แสดงวันที่แบบไทย ปี พ.ศ. เช่น "พุธที่ 2 ธันวาคม 2569" */
export function formatThaiDate(iso: string): string {
  const [year, month, day] = parseParts(iso);
  return thaiDateFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}
