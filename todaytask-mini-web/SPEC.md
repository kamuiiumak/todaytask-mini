## Strict Agent Boundaries & Safety Rules
1. **NO Terminal Execution:** ห้ามรันคำสั่งใน Terminal เองโดยเด็ดขาด ไม่ว่าจะเป็นคำสั่ง `ng`, `npm`, `dotnet`, `docker`, `git` หรือคำสั่งลบ/ย้ายไฟล์ ให้ทำหน้าที่เขียนโค้ดหรือแก้ไขไฟล์โค้ดเท่านั้น แล้วพิมพ์คำสั่ง Terminal ที่จำเป็นให้ฉันเป็นคนคัดลอกไปรันเอง
2. **NO Sensitive Config Edits:** ห้ามอ่าน สร้าง หรือแก้ไขไฟล์ตั้งค่าที่มีข้อมูลสำคัญ (เช่น `.env`, `appsettings.Development.json`, connection strings, passwords, tokens) ให้สร้างเฉพาะไฟล์ตัวอย่าง (เช่น `appsettings.Development.example.json`) และบอกวิธีตั้งค่าให้ฉันกรอกเอง
3. **Explain Before Applying:** ทุกครั้งที่สร้างหรือแก้โค้ด ให้สรุปสั้นๆ ว่าแก้ไฟล์ไหนบ้าง และบอกขั้นตอนที่ฉันต้องรันหรือทดสอบเองใน Terminal ต่อจากนั้น
# TodayTask Mini - Frontend Specification
- **Tech Stack**: Angular 22 (Standalone Components, Signals, `@if`/`@for`), Angular Material, Reactive Forms, Vitest
- **Architecture**:
  - `src/app/core/api/` (Services: `task`, `project`, `category` — เริ่มต้นใช้ Mock Data ใน memory ตามหัวข้อ `B4` และสัญญา `A5`)
  - `src/app/core/models/` (DTOs ตาม `A5`: `TaskDto` ใช้ฟิลด์ `duration`, `completedAt`, และ nested `project`/`category`; `DailyTasksDto`; `PagedResult<T>` ใช้ `totalItems` และ `totalHours`; `ProjectDto`; `CategoryDto`)
  - `src/app/core/interceptors/` (`problemDetailsInterceptor` แปลง `ProblemDetails` เป็นข้อความภาษาไทยแสดง `MatSnackBar` ยกเว้น error ระดับฟิลด์ `400`/`409` ที่ฟอร์มรับไปแสดงใต้ช่องกรอกเอง)
  - `src/app/core/config/` (`task-rules.ts` และ `environment.ts`)
  - `src/app/shared/` (`StatusBadgeComponent`, `ConfirmDialogComponent`, `EmptyStateComponent`, `form-utils.ts`)
  - `src/app/layout/` (Main shell + responsive Sidenav 4 เมนู)
  - `src/app/features/` (`today`, `tasks`, `projects`, `categories` — ทุกหน้าต้องมี loading, empty, error state)
- **API Contract (`A5`)**:
  - ค้นหางานใน `GET /api/tasks` และ `GET /api/tasks/summary` ใช้ query param `q` และเรียงตามคอลัมน์ชั่วโมงด้วย `sort=duration`
  - ปิดงาน `PATCH /api/tasks/{id}/complete` ส่ง `{ duration }`, ลบงาน `DELETE /api/tasks/{id}` ส่ง `{ reason }`
  - เปิด/ปิดใช้งานหมวดหมู่ส่งผ่าน `PUT /api/categories/{id}`
- **Business Rules (`task-rules.ts`)**:
  - `MAX_TITLE_CHARS = 255` (R1)
  - `MIN_DESCRIPTION_CHARS = 15` (R4, บังคับเฉพาะเมื่อกรอก)
  - `MIN_HOURS_PER_ENTRY = 0.25`, `HOUR_STEP = 0.25` (R5 — อนุญาต `0` ตอนเพิ่ม/แก้ไข, บังคับเมื่อปิดงาน)
  - `BACKDATE_LIMIT_DAYS = 5` (R6)
  - `MAX_DAILY_HOURS_SOFT = 9` (R7: เตือนสีส้ม), `MAX_DAILY_HOURS_HARD = 14` (R8: บล็อก และคืน error ใต้ key `duration`)
  - `R9`: งานที่ปิดแล้ว (`completed`, `closed_without_work`) ห้ามแก้ไข (409)
  - `MIN_DELETE_REASON_CHARS = 10` (R10: Soft delete), `R11`: งานที่ถูกลบต้องไม่แสดงในทุกหน้าและไม่ถูกนับในชั่วโมงรวม
  - Project code regex: `^[A-Z0-9-]{1,20}$` แปลงตัวพิมพ์ใหญ่อัตโนมัติ (P1), สถานะ: `active`, `on_hold`, `completed` (P2), ห้ามลบโครงการ (P3)
  - Category: บังคับชื่อไทยและอังกฤษ ห้ามซ้ำ (C1), ลบได้เฉพาะเมื่อ `taskCount === 0` (C2, คืน 409 เมื่อมีงานใช้)
- **Status Priority (เรียงลำดับบนชนะล่าง — A4)**:
  1. `closed_without_work` -> "ปิดโดยไม่ได้ทำ"
  2. `completed` -> "เสร็จแล้ว"
  3. `taskDate < วันนี้` -> "ค้าง" (`pending`)
  4. อื่นๆ -> "กำลังทำ" (`active`)
