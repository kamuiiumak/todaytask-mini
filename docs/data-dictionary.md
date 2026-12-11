# Data Dictionary — TodayTask Mini

> **Database Engine:** SQL Server 2022  
> **Primary Key:** `UNIQUEIDENTIFIER` (`Guid` UUIDv7) ทุกตาราง  
> **Naming Convention:** `snake_case`

---

## 1. ตาราง `users` (ผู้ใช้งานและสิทธิ์การเข้าถึง)

เก็บบัญชีผู้ใช้สำหรับระบบ Login (Username + Password + Stateless JWT) และการแยกสิทธิ์ระหว่างพนักงาน (`user`) กับผู้ดูแลระบบ (`admin`)  
ห้ามลบผู้ใช้ที่มีประวัติงานออกจากระบบ (ปิดการใช้งานผ่าน `is_active = 0` แทน)

| ลำดับ | ชื่อคอลัมน์ | ชนิดข้อมูล (SQL Server) | NULL ได้ไหม | Default | Constraint / Index | คำอธิบาย |
|---|---|---|---|---|---|---|
| 1 | `id` | `UNIQUEIDENTIFIER` | NO | — *(สร้างจาก App UUIDv7)* | `PK_users` | รหัสประจำผู้ใช้ (Primary Key) |
| 2 | `username` | `NVARCHAR(50)` | NO | — | `UX_users_username` (`UNIQUE`) | ชื่อผู้ใช้สำหรับเข้าสู่ระบบ ห้ามซ้ำ |
| 3 | `password_hash` | `NVARCHAR(255)` | NO | — | — | รหัสผ่านที่ผ่านการ Hash แล้ว (`PasswordHasher`) ห้ามเก็บรหัสผ่านจริง |
| 4 | `display_name` | `NVARCHAR(100)` | NO | — | — | ชื่อที่ใช้แสดงบนหน้าจอและ Sidebar |
| 5 | `role` | `VARCHAR(20)` | NO | `'user'` | `CK_users_role`, `IX_users_role_active` | บทบาทผู้ใช้ (`user` \| `admin`) ใช้แยกเมนูและสิทธิ์ API |
| 6 | `is_active` | `BIT` | NO | `1` | `IX_users_role_active` | สถานะบัญชี (`1` = ใช้งานได้, `0` = ปิดใช้งาน/ห้ามล็อกอิน) |
| 7 | `created_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่สร้างบัญชี |
| 8 | `created_by` | `NVARCHAR(50)` | NO | `'system'` | — | `username` / รหัสผู้สร้างข้อมูล |
| 9 | `updated_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่แก้ไขล่าสุด |
| 10 | `updated_by` | `NVARCHAR(50)` | NO | `'system'` | — | `username` / รหัสผู้แก้ไขล่าสุด |

---

## 2. ตาราง `projects` (โครงการ)

เก็บข้อมูลโครงการและสถานะการใช้งาน ห้ามลบข้อมูลออกจากระบบ (`P3`) ให้เปลี่ยนค่า `status` แทน (เฉพาะ `admin` ที่สร้าง/แก้ไขได้, `user` อ่านได้เฉพาะที่ใช้เลือกใน Dropdown)

| ลำดับ | ชื่อคอลัมน์ | ชนิดข้อมูล (SQL Server) | NULL ได้ไหม | Default | Constraint / Index | คำอธิบาย |
|---|---|---|---|---|---|---|
| 1 | `id` | `UNIQUEIDENTIFIER` | NO | — *(สร้างจาก App UUIDv7)* | `PK_projects` | รหัสประจำโครงการ (Primary Key) |
| 2 | `code` | `NVARCHAR(20)` | NO | — | `UX_projects_code` (`UNIQUE`) | รหัสโครงการตัวพิมพ์ใหญ่ (`^[A-Z0-9-]{1,20}$`) ห้ามซ้ำตามกฎ `P1` |
| 3 | `name` | `NVARCHAR(120)` | NO | — | — | ชื่อโครงการ |
| 4 | `color` | `CHAR(7)` | NO | `'#28376E'` | — | สีที่ใช้แสดงผลรูปแบบ Hex เช่น `#28376E` |
| 5 | `status` | `VARCHAR(20)` | NO | `'active'` | `CK_projects_status`, `IX_projects_status` | สถานะโครงการ (`active` \| `on_hold` \| `completed`) ตามกฎ `P2` และ `P4` |
| 6 | `created_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่สร้างข้อมูล |
| 7 | `created_by` | `NVARCHAR(50)` | NO | — | — | รหัส / `username` ผู้สร้างข้อมูล (อ่านจาก JWT Claim) |
| 8 | `updated_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่แก้ไขล่าสุด |
| 9 | `updated_by` | `NVARCHAR(50)` | NO | — | — | รหัส / `username` ผู้แก้ไขล่าสุด (อ่านจาก JWT Claim) |

---

## 3. ตาราง `categories` (หมวดหมู่งาน)

เก็บหมวดหมู่ของงานทั้งภาษาไทยและอังกฤษ ห้ามซ้ำทั้งสองภาษา (`C1`) ลบจริงได้เฉพาะกรณีที่ไม่มีงานของพนักงานคนใดใช้งานอยู่ (`C2`, จัดการได้เฉพาะ `admin`)

| ลำดับ | ชื่อคอลัมน์ | ชนิดข้อมูล (SQL Server) | NULL ได้ไหม | Default | Constraint / Index | คำอธิบาย |
|---|---|---|---|---|---|---|
| 1 | `id` | `UNIQUEIDENTIFIER` | NO | — *(สร้างจาก App UUIDv7)* | `PK_categories` | รหัสประจำหมวดหมู่ (Primary Key) |
| 2 | `name_th` | `NVARCHAR(100)` | NO | — | `UX_categories_name_th` (`UNIQUE`) | ชื่อหมวดหมู่ภาษาไทย บังคับกรอกและห้ามซ้ำ (`C1`) |
| 3 | `name_en` | `NVARCHAR(100)` | NO | — | `UX_categories_name_en` (`UNIQUE`) | ชื่อหมวดหมู่ภาษาอังกฤษ บังคับกรอกและห้ามซ้ำ (`C1`) |
| 4 | `is_active` | `BIT` | NO | `1` | `IX_categories_is_active` | สถานะเปิด/ปิดใช้งาน (`1` = เปิดใช้งาน, `0` = ปิดใช้งาน ตามกฎ `C3`) |
| 5 | `created_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่สร้างข้อมูล |
| 6 | `created_by` | `NVARCHAR(50)` | NO | — | — | รหัส / `username` ผู้สร้างข้อมูล (อ่านจาก JWT Claim) |
| 7 | `updated_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่แก้ไขล่าสุด |
| 8 | `updated_by` | `NVARCHAR(50)` | NO | — | — | รหัส / `username` ผู้แก้ไขล่าสุด (อ่านจาก JWT Claim) |

---

## 4. ตาราง `tasks` (งานประจำวัน)

เก็บรายการงานประจำวันแยกตามเจ้าของงาน (`user_id`), ชั่วโมงการทำงาน, ข้อมูลการปิดงาน, Soft Delete และรองรับ Bonus ปิดงาน 0 ชม. (`closed_without_work`)  
**หมายเหตุตามข้อ B2.8:** ตารางนี้ **ไม่มีคอลัมน์ `status`** โดยสถานะจะถูกคำนวณที่ Application Layer จากคอลัมน์ที่มีอยู่ (ดูหัวข้อ 5)

| ลำดับ | ชื่อคอลัมน์ | ชนิดข้อมูล (SQL Server) | NULL ได้ไหม | Default | Constraint / Index | คำอธิบาย |
|---|---|---|---|---|---|---|
| 1 | `id` | `UNIQUEIDENTIFIER` | NO | — *(สร้างจาก App UUIDv7)* | `PK_tasks` | รหัสประจำงาน (Primary Key) |
| 2 | `user_id` | `UNIQUEIDENTIFIER` | NO | — | `FK_tasks_users_user_id`, `IX_tasks_user_id_task_date_active` | อ้างอิง `users.id` (อ่านจาก JWT Claim `sub` เพื่อแยกงานรายพนักงาน 100% และคิดโควตา 9/14 ชม. แยกบุคคล) |
| 3 | `title` | `NVARCHAR(255)` | NO | — | — | ชื่องาน ห้ามว่างและยาวไม่เกิน 255 ตัวอักษร (`R1`) |
| 4 | `description` | `NVARCHAR(MAX)` | YES | `NULL` | — | คำอธิบายงาน (ถ้ากรอกต้องยาว ≥ 15 ตัวอักษรที่ Service/Validation ตาม `R4`) |
| 5 | `task_date` | `DATE` | NO | — | `IX_tasks_user_id_task_date_active`, `IX_tasks_project_id_task_date_active` | วันที่ของงาน (เฉพาะวันที่ ไม่มีเวลา) ใช้กับ `R6` และคำนวณ `pending` |
| 6 | `duration` | `DECIMAL(5,2)` | NO | `0.00` | `CK_tasks_duration` | ชั่วโมงที่ใช้ทำงาน (`>= 0`, ใช้เลขทศนิยมแม่นยำแทน `FLOAT`; กฎ `R5` และ `R8`) |
| 7 | `project_id` | `UNIQUEIDENTIFIER` | NO | — | `FK_tasks_projects_project_id`, `IX_tasks_project_id_task_date_active` | อ้างอิง `projects.id` (ต้อง `active` ตอนสร้าง/แก้ไขตาม `R2`/`P4`) |
| 8 | `category_id` | `UNIQUEIDENTIFIER` | NO | — | `FK_tasks_categories_category_id`, `IX_tasks_category_id_active` | อ้างอิง `categories.id` (ต้อง `is_active = 1` ตอนสร้าง/แก้ไขตาม `R3`/`C3`) |
| 9 | `completed_at` | `DATETIMEOFFSET(7)` | YES | `NULL` | — | วัน-เวลาที่ปิดงานสำเร็จ (`NOT NULL` = ปิดงานแล้ว ตาม `A4` และ `R9`) |
| 10 | `deleted_at` | `DATETIMEOFFSET(7)` | YES | `NULL` | Used by Filtered Indexes | วัน-เวลาที่ถูกลบแบบ Soft Delete (`NULL` = งานปกติ, `NOT NULL` = ถูกลบ ตาม `R10`/`R11`) |
| 11 | `delete_reason` | `NVARCHAR(500)` | YES | `NULL` | — | เหตุผลในการลบงาน (บังคับ ≥ 10 ตัวอักษรเมื่อ `deleted_at IS NOT NULL` ตาม `R10`) |
| 12 | `closed_without_work_reason_code` | `VARCHAR(30)` | YES | `NULL` | `CK_tasks_close_reason_code` | *(Bonus #46)* รหัสเหตุผลกรณีปิดงาน 0 ชม. (`cancelled_by_manager` \| `forgot_to_do` \| `insufficient_time` \| `other`) |
| 13 | `closed_without_work_reason_note` | `NVARCHAR(500)` | YES | `NULL` | — | *(Bonus #46)* ข้อความเหตุผลเพิ่มเติม (บังคับกรอกเมื่อเลือก `other`) |
| 14 | `created_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่สร้างงาน |
| 15 | `created_by` | `NVARCHAR(50)` | NO | — | — | รหัส / `username` พนักงานผู้สร้างงาน (Audit Trail จาก JWT Claim) |
| 16 | `updated_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่แก้ไขงานล่าสุด |
| 17 | `updated_by` | `NVARCHAR(50)` | NO | — | — | รหัส / `username` ผู้แก้ไขงานล่าสุด (Audit Trail จาก JWT Claim) |

---

## 5. วิธีคำนวณ `status` ของงาน (ตามข้อ B2.8 และ A4)

ตาราง `tasks` **ไม่เก็บคอลัมน์ `status`** เพื่อป้องกันข้อมูลล้าสมัยเมื่อเปลี่ยนวัน แต่ Backend จะคำนวณในฟังก์ชันเดียว (`TaskStatusCalculator`) ด้วยลำดับความสำคัญจากบนลงล่าง **(ข้อบนชนะข้อล่าง)**:

| ลำดับ | เงื่อนไขจากคอลัมน์ใน DB | ค่า `status` ที่คืนใน DTO | ป้ายภาษาไทย (Frontend) | หมายเหตุ |
|---|---|---|---|---|
| 1 | `closed_without_work_reason_code IS NOT NULL` | `closed_without_work` | ปิดโดยไม่ได้ทำ | ปิดงาน 0 ชม. พร้อมระบุเหตุผล (Bonus #46) |
| 2 | `completed_at IS NOT NULL` | `completed` | เสร็จแล้ว | ปิดงานพร้อมระบุชั่วโมงจริงแล้ว (แม้ `task_date < วันนี้` ก็ต้องได้ `completed`) |
| 3 | `task_date < วันนี้ (ตามเวลาไทย Asia/Bangkok)` | `pending` | ค้าง | ยังไม่ปิดงานและเลยวันที่กำหนดแล้ว |
| 4 | เงื่อนไขอื่นๆ (`task_date >= วันนี้` และยังไม่ปิด) | `active` | กำลังทำ | งานที่ยังเปิดอยู่ของวันนี้หรือล่วงหน้า |

**การกรองใน Database ตามสถานะ (`GET /api/tasks?status=...`):**  
แปลงเงื่อนไขทั้ง 4 ข้อเป็น `WHERE` Predicate โดยตรงเพื่อให้ทำ Filter/Pagination ใน Database ได้ 100% ตามข้อ C2.16:
- `closed_without_work` → `t.ClosedWithoutWorkReasonCode != null`
- `completed` → `t.ClosedWithoutWorkReasonCode == null && t.CompletedAt != null`
- `pending` → `t.ClosedWithoutWorkReasonCode == null && t.CompletedAt == null && t.TaskDate < today`
- `active` → `t.ClosedWithoutWorkReasonCode == null && t.CompletedAt == null && t.TaskDate >= today`

**Soft Delete (`R10` / `R11`):**  
งานที่ `deleted_at IS NOT NULL` จะถูกตัดออกทุก Query ด้วย **EF Core Global Query Filter** (`t => t.DeletedAt == null`) จึงไม่แสดงในทุกหน้าจอ ไม่ถูกนับในจำนวนงาน (`taskCount`), และไม่ถูกนำมาคิดในชั่วโมงรวมรายวัน (`R8`)

---

## 6. สรุป Constraints และ Indexes ทั้งหมด

### Check & Unique Constraints
| ชื่อ Constraint | ตาราง | เงื่อนไข | อ้างอิงกฎ |
|---|---|---|---|
| `UX_users_username` | `users` | `UNIQUE (username)` | ชื่อผู้ใช้เข้าสู่ระบบห้ามซ้ำ |
| `CK_users_role` | `users` | `role IN ('user', 'admin')` | แยกสิทธิ์เมนูและ API ชัดเจน |
| `UX_projects_code` | `projects` | `UNIQUE (code)` | `P1` |
| `CK_projects_status` | `projects` | `status IN ('active', 'on_hold', 'completed')` | `P2` |
| `UX_categories_name_th` | `categories` | `UNIQUE (name_th)` | `C1` |
| `UX_categories_name_en` | `categories` | `UNIQUE (name_en)` | `C1` |
| `CK_tasks_duration` | `tasks` | `duration >= 0` | `R5` |
| `CK_tasks_close_reason_code` | `tasks` | `closed_without_work_reason_code IS NULL OR closed_without_work_reason_code IN ('cancelled_by_manager', 'forgot_to_do', 'insufficient_time', 'other')` | `Bonus #46` |

### Indexes
| ชื่อ Index | ตาราง | คอลัมน์ / Filter | ใช้กับ Query / หน้าจอ |
|---|---|---|---|
| `IX_users_role_active` | `users` | `(role, is_active)` | ตรวจสอบบัญชีที่ใช้งานได้และแยกสิทธิ์ `admin`/`user` |
| `IX_projects_status` | `projects` | `(status)` | `GET /api/projects?status=` และโหลด dropdown เฉพาะ `active` (`R2`/`P4`) |
| `IX_categories_is_active` | `categories` | `(is_active)` | `GET /api/categories?activeOnly=true` (`R3`/`C3`) |
| `IX_tasks_user_id_task_date_active` | `tasks` | `(user_id, task_date)` `INCLUDE (duration, completed_at, closed_without_work_reason_code, project_id, category_id)` `WHERE deleted_at IS NULL` | หน้า `/today`, `/api/tasks/summary`, และคำนวณผลรวม `SUM(duration)` แยกตามพนักงานตามกฎ `R8` |
| `IX_tasks_project_id_task_date_active` | `tasks` | `(project_id, task_date DESC)` `WHERE deleted_at IS NULL` | หน้า `/tasks` ที่กรองตามโครงการ + เดือน (`task_date`) พร้อมเรียงวันที่ และนับ `taskCount`/`totalHours` ของโครงการ |
| `IX_tasks_category_id_active` | `tasks` | `(category_id)` `WHERE deleted_at IS NULL` | นับ `taskCount` ในหน้า `/categories` และเช็กเงื่อนไขห้ามลบกฎ `C2` |

---

## 7. แผนข้อมูลตั้งต้น (Seed Data ตาม B4 + ระบบ Login)

- **ผู้ใช้งาน (3 บัญชี — รหัสผ่าน Hash ด้วย `PasswordHasher`):**
  - `admin` (`role = admin`) — ผู้ดูแลระบบ จัดการโครงการ/หมวดหมู่และดูภาพรวม
  - `user01` (`role = user`) — พนักงานคนที่ 1
  - `user02` (`role = user`) — พนักงานคนที่ 2
- **โครงการ (3 รายการ):** `BT-HRMS` (`active`), `BT-TASK` (`active`), `BT-OLD` (`completed`)
- **หมวดหมู่ (5 รายการ):** `ประชุม / Meeting`, `พัฒนาระบบ / Development`, `วางแผน / Planning`, `งานธุรการ / Admin` *(ปิดใช้งานหรือไม่มีงานเพื่อทดสอบ C2)*, `วิจัย / Research`
- **งาน (≥ 22 รายการ):** กระจายในเดือนปัจจุบันและเดือนก่อนหน้า แยกเจ้าของเป็นชุดของ `user01` และชุดของ `user02` ชัดเจน ครอบคลุมครบทุกสถานะ (`active`, `completed`, `pending`, `closed_without_work`) เพื่อทดสอบการแยกงานรายบุคคลหลัง Login
