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
| 3 | `password_hash` | `NVARCHAR(255)` | NO | — | — | รหัสผ่านที่ผ่านการ Hash แล้ว (`Pbkdf2PasswordHashService` — PBKDF2-SHA256 100,000 รอบ พร้อม Salt สุ่ม) ห้ามเก็บรหัสผ่านจริง |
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
| 2 | `code` | `VARCHAR(20)` | NO | — | `UX_projects_code` (`UNIQUE`) | รหัสโครงการตัวพิมพ์ใหญ่ (`^[A-Z0-9-]{1,20}$`) ห้ามซ้ำตามกฎ `P1` |
| 3 | `name` | `NVARCHAR(120)` | NO | — | — | ชื่อโครงการ |
| 4 | `color` | `VARCHAR(7)` | NO | `'#28376E'` | — | สีที่ใช้แสดงผลรูปแบบ Hex เช่น `#28376E` |
| 5 | `status` | `VARCHAR(20)` | NO | `'active'` | `CK_projects_status`, `IX_projects_status` | สถานะโครงการ (`active` \| `on_hold` \| `completed`) ตามกฎ `P2` และ `P4` |
| 6 | `created_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่สร้างข้อมูล |
| 7 | `created_by` | `NVARCHAR(50)` | NO | `'system'` | — | รหัส / `username` ผู้สร้างข้อมูล (อ่านจาก JWT Claim) |
| 8 | `updated_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่แก้ไขล่าสุด |
| 9 | `updated_by` | `NVARCHAR(50)` | NO | `'system'` | — | รหัส / `username` ผู้แก้ไขล่าสุด (อ่านจาก JWT Claim) |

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
| 6 | `created_by` | `NVARCHAR(50)` | NO | `'system'` | — | รหัส / `username` ผู้สร้างข้อมูล (อ่านจาก JWT Claim) |
| 7 | `updated_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่แก้ไขล่าสุด |
| 8 | `updated_by` | `NVARCHAR(50)` | NO | `'system'` | — | รหัส / `username` ผู้แก้ไขล่าสุด (อ่านจาก JWT Claim) |

---

## 4. ตาราง `tasks` (งานประจำวัน)

เก็บรายการงานประจำวันแยกตามเจ้าของงาน (`user_id`), ชั่วโมงการทำงาน, ข้อมูลการปิดงาน, Soft Delete และรองรับ Bonus ปิดงาน 0 ชม. (`closed_without_work`)  
**หมายเหตุตามข้อ B2.8:** ตารางนี้ **ไม่มีคอลัมน์ `status`** โดยสถานะจะถูกคำนวณที่ Application Layer จากคอลัมน์ที่มีอยู่ (ดูหัวข้อ 5)

| ลำดับ | ชื่อคอลัมน์ | ชนิดข้อมูล (SQL Server) | NULL ได้ไหม | Default | Constraint / Index | คำอธิบาย |
|---|---|---|---|---|---|---|
| 1 | `id` | `UNIQUEIDENTIFIER` | NO | — *(สร้างจาก App UUIDv7)* | `PK_tasks` | รหัสประจำงาน (Primary Key) |
| 2 | `user_id` | `UNIQUEIDENTIFIER` | NO | — | `FK_tasks_users_user_id`, `IX_tasks_user_id_task_date_active` | อ้างอิง `users.id` (อ่านจาก JWT Claim `sub` เพื่อแยกงานรายพนักงาน 100% และคิดโควตา 9/14 ชม. แยกบุคคล) |
| 3 | `title` | `NVARCHAR(255)` | NO | — | — | ชื่องาน ห้ามว่างและยาวไม่เกิน 255 ตัวอักษร (`R1`) |
| 4 | `description` | `NVARCHAR(2000)` | YES | `NULL` | — | คำอธิบายงาน (ถ้ากรอกต้องยาว ≥ 15 และ ≤ 2,000 ตัวอักษร ตามกฎ `R4`) |
| 5 | `task_date` | `DATE` | NO | — | `IX_tasks_user_id_task_date_active` | วันที่ของงาน (เฉพาะวันที่ ไม่มีเวลา) ใช้กับ `R6` และคำนวณ `pending` |
| 6 | `duration` | `DECIMAL(5,2)` | NO | `0.00` | `CK_tasks_duration_non_negative`, `CK_tasks_duration_quarter_step` | ชั่วโมงที่ใช้ทำงาน (`>= 0`, ทีละ `0.25`, ใช้เลขทศนิยมแม่นยำแทน `FLOAT`; กฎ `R5` และ `R8`) |
| 7 | `project_id` | `UNIQUEIDENTIFIER` | NO | — | `FK_tasks_projects_project_id`, `IX_tasks_project_id` | อ้างอิง `projects.id` (ต้อง `active` ตอนสร้าง/แก้ไขตาม `R2`/`P4`) |
| 8 | `category_id` | `UNIQUEIDENTIFIER` | NO | — | `FK_tasks_categories_category_id`, `IX_tasks_category_id` | อ้างอิง `categories.id` (ต้อง `is_active = 1` ตอนสร้าง/แก้ไขตาม `R3`/`C3`) |
| 9 | `completed_at` | `DATETIMEOFFSET(7)` | YES | `NULL` | — | วัน-เวลาที่ปิดงานสำเร็จ (`NOT NULL` = ปิดงานแล้ว ตาม `A4` และ `R9`) |
| 10 | `deleted_at` | `DATETIMEOFFSET(7)` | YES | `NULL` | `CK_tasks_soft_delete_consistency`, `IX_tasks_deleted_at` | วัน-เวลาที่ถูกลบแบบ Soft Delete (`NULL` = งานปกติ, `NOT NULL` = ถูกลบ ตาม `R10`/`R11`) |
| 11 | `delete_reason` | `NVARCHAR(500)` | YES | `NULL` | `CK_tasks_soft_delete_consistency` | เหตุผลในการลบงาน (บังคับ ≥ 10 ตัวอักษรเมื่อ `deleted_at IS NOT NULL` ตาม `R10`) |
| 12 | `closed_without_work_reason_code` | `VARCHAR(30)` | YES | `NULL` | `CK_tasks_closed_reason` | *(Bonus #46)* รหัสเหตุผลกรณีปิดงาน 0 ชม. (`cancelled_by_manager` \| `forgot_to_do` \| `insufficient_time` \| `other`) |
| 13 | `closed_without_work_note` | `NVARCHAR(500)` | YES | `NULL` | — | *(Bonus #46)* ข้อความเหตุผลเพิ่มเติม (บังคับกรอกเมื่อเลือก `other`) |
| 14 | `created_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่สร้างงาน |
| 15 | `created_by` | `NVARCHAR(50)` | NO | `'system'` | — | รหัส / `username` พนักงานผู้สร้างงาน (Audit Trail จาก JWT Claim) |
| 16 | `updated_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่แก้ไขงานล่าสุด |
| 17 | `updated_by` | `NVARCHAR(50)` | NO | `'system'` | — | รหัส / `username` ผู้แก้ไขงานล่าสุด (Audit Trail จาก JWT Claim) |

---

## 5. ตาราง `support_requests` (คำขอช่วยเหลือและแจ้งลืมรหัสผ่าน)

เก็บคำขอช่วยเหลือที่ผู้ใช้ส่งมาจากหน้า Login (เช่น ลืมรหัสผ่าน ปัญหาการเข้าใช้งาน) เพื่อแจ้งเตือนและให้ผู้ดูแลระบบ (`admin`) ดำเนินการรีเซ็ตรหัสผ่านหรือปิดงานคำขอ

| ลำดับ | ชื่อคอลัมน์ | ชนิดข้อมูล (SQL Server) | NULL ได้ไหม | Default | Constraint / Index | คำอธิบาย |
|---|---|---|---|---|---|---|
| 1 | `id` | `UNIQUEIDENTIFIER` | NO | — *(สร้างจาก App UUIDv7)* | `PK_support_requests` | รหัสประจำคำขอ (Primary Key) |
| 2 | `user_id` | `UNIQUEIDENTIFIER` | YES | `NULL` | `FK_support_requests_users_user_id`, `IX_support_requests_user_id` | อ้างอิง `users.id` เมื่อตรงกับบัญชีที่มีในระบบ (`NULL` หากไม่พบบัญชีเพื่อป้องกัน Username Enumeration) |
| 3 | `username` | `NVARCHAR(50)` | NO | — | — | ชื่อผู้ใช้ที่ผู้แจ้งระบุในฟอร์มช่วยเหลือ |
| 4 | `request_type` | `VARCHAR(30)` | NO | `'forgot_password'` | `CK_support_requests_type` | ประเภทคำขอ (`forgot_password` \| `account_issue` \| `other`) |
| 5 | `contact_info` | `NVARCHAR(120)` | YES | `NULL` | — | ช่องทางติดต่อกลับ (เบอร์ภายใน, Line, อีเมล) |
| 6 | `message` | `NVARCHAR(500)` | YES | `NULL` | — | รายละเอียดเพิ่มเติมจากผู้แจ้ง |
| 7 | `requested_password_hash` | `NVARCHAR(255)` | YES | `NULL` | — | PBKDF2-SHA256 Hash ของรหัสผ่านใหม่ที่ผู้ขอระบุมา (ส่งผ่าน RSA และล้างค่าเป็น `NULL` ทันทีหลัง Admin อนุมัติ) |
| 8 | `status` | `VARCHAR(20)` | NO | `'pending'` | `CK_support_requests_status`, `IX_support_requests_status_created_at` | สถานะคำขอ (`pending` \| `resolved`) |
| 9 | `resolution_note` | `NVARCHAR(255)` | YES | `NULL` | — | บันทึกการดำเนินการของ Admin |
| 10 | `resolved_by` | `NVARCHAR(50)` | YES | `NULL` | — | `username` ของ Admin ที่ปิดคำขอ |
| 11 | `resolved_at` | `DATETIMEOFFSET(7)` | YES | `NULL` | — | วัน-เวลาที่ปิดคำขอ |
| 12 | `created_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | `IX_support_requests_status_created_at` | วัน-เวลาที่ส่งคำขอ |
| 13 | `updated_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | — | วัน-เวลาที่อัปเดตล่าสุด |

---

## 6. ตาราง `notifications` (การแจ้งเตือนภายในระบบ)

เก็บรายการแจ้งเตือนรายบุคคล (`user_id`) เพื่อแสดงตัวเลขแจ้งเตือน (Unread Badge) และประวัติการอ่านทั้งฝั่งพนักงานและผู้ดูแลระบบ

| ลำดับ | ชื่อคอลัมน์ | ชนิดข้อมูล (SQL Server) | NULL ได้ไหม | Default | Constraint / Index | คำอธิบาย |
|---|---|---|---|---|---|---|
| 1 | `id` | `UNIQUEIDENTIFIER` | NO | — *(สร้างจาก App UUIDv7)* | `PK_notifications` | รหัสประจำการแจ้งเตือน (Primary Key) |
| 2 | `user_id` | `UNIQUEIDENTIFIER` | NO | — | `FK_notifications_users_user_id`, `IX_notifications_user_id_is_read_created_at` | อ้างอิง `users.id` ผู้รับการแจ้งเตือน |
| 3 | `type` | `VARCHAR(40)` | NO | `'system'` | `CK_notifications_type` | ประเภทแจ้งเตือน (`support_request_created` \| `support_request_resolved` \| `user_registered` \| `task_pending_reminder` \| `password_reset` \| `system`) |
| 4 | `title` | `NVARCHAR(150)` | NO | — | — | หัวข้อแจ้งเตือนแบบสั้น |
| 5 | `message` | `NVARCHAR(500)` | NO | — | — | ข้อความรายละเอียดการแจ้งเตือน |
| 6 | `link_url` | `NVARCHAR(255)` | YES | `NULL` | — | เส้นทางหน้าเว็บปลายทางเมื่อคลิก (เช่น `/support-requests`, `/users`, `/tasks?status=pending`) |
| 7 | `reference_id` | `UNIQUEIDENTIFIER` | YES | `NULL` | — | รหัสอ้างอิงเรคคอร์ดต้นเรื่อง (เช่น `support_requests.id`, `users.id`) |
| 8 | `is_read` | `BIT` | NO | `0` | `CK_notifications_read_consistency`, `IX_notifications_user_id_is_read_created_at` | สถานะการอ่าน (`0` = ยังไม่อ่าน, `1` = อ่านแล้ว) |
| 9 | `read_at` | `DATETIMEOFFSET(7)` | YES | `NULL` | `CK_notifications_read_consistency` | วัน-เวลาที่กดอ่าน (ต้องสัมพันธ์กับ `is_read`) |
| 10 | `created_at` | `DATETIMEOFFSET(7)` | NO | `SYSDATETIMEOFFSET()` | `IX_notifications_user_id_is_read_created_at` | วัน-เวลาที่สร้างการแจ้งเตือน |

---

## 7. วิธีคำนวณ `status` ของงาน (ตามข้อ B2.8 และ A4)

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

## 8. สรุป Constraints และ Indexes ทั้งหมด

### Check & Unique Constraints
| ชื่อ Constraint | ตาราง | เงื่อนไข | อ้างอิงกฎ |
|---|---|---|---|
| `UX_users_username` | `users` | `UNIQUE (username)` | ชื่อผู้ใช้เข้าสู่ระบบห้ามซ้ำ |
| `CK_users_role` | `users` | `role IN ('user', 'admin')` | แยกสิทธิ์เมนูและ API ชัดเจน |
| `UX_projects_code` | `projects` | `UNIQUE (code)` | `P1` |
| `CK_projects_status` | `projects` | `status IN ('active', 'on_hold', 'completed')` | `P2` |
| `UX_categories_name_th` | `categories` | `UNIQUE (name_th)` | `C1` |
| `UX_categories_name_en` | `categories` | `UNIQUE (name_en)` | `C1` |
| `CK_tasks_duration_non_negative` | `tasks` | `duration >= 0` | `R5` |
| `CK_tasks_duration_quarter_step` | `tasks` | `[duration] * 4 = FLOOR([duration] * 4)` | `R5` |
| `CK_tasks_closed_reason` | `tasks` | `closed_without_work_reason_code IS NULL OR closed_without_work_reason_code IN ('cancelled_by_manager', 'forgot_to_do', 'insufficient_time', 'other')` | `Bonus #46` |
| `CK_tasks_soft_delete_consistency` | `tasks` | `([deleted_at] IS NULL AND [delete_reason] IS NULL) OR ([deleted_at] IS NOT NULL AND LEN(LTRIM(RTRIM([delete_reason]))) >= 10)` | `R10` / `R11` |
| `CK_support_requests_type` | `support_requests` | `request_type IN ('forgot_password', 'account_issue', 'other')` | ประเภทคำขอช่วยเหลือ |
| `CK_support_requests_status` | `support_requests` | `status IN ('pending', 'resolved')` | สถานะคำขอช่วยเหลือ |
| `CK_notifications_type` | `notifications` | `type IN ('support_request_created', 'support_request_resolved', 'user_registered', 'task_pending_reminder', 'password_reset', 'system')` | ประเภทการแจ้งเตือน |
| `CK_notifications_read_consistency` | `notifications` | `([is_read] = 0 AND [read_at] IS NULL) OR ([is_read] = 1 AND [read_at] IS NOT NULL)` | ความสอดคล้องของสถานะการอ่านกับเวลาที่อ่าน |

### Indexes
| ชื่อ Index | ตาราง | คอลัมน์ / Filter | ใช้กับ Query / หน้าจอ |
|---|---|---|---|
| `IX_users_role_active` | `users` | `(role, is_active)` | ตรวจสอบบัญชีที่ใช้งานได้และแยกสิทธิ์ `admin`/`user` |
| `IX_projects_status` | `projects` | `(status)` | `GET /api/projects?status=` และโหลด dropdown เฉพาะ `active` (`R2`/`P4`) |
| `IX_categories_is_active` | `categories` | `(is_active)` | `GET /api/categories?activeOnly=true` (`R3`/`C3`) |
| `IX_tasks_user_id_task_date_active` | `tasks` | `(user_id, task_date)` `INCLUDE (duration, completed_at, closed_without_work_reason_code, project_id, category_id)` `WHERE deleted_at IS NULL` | หน้า `/today`, `/api/tasks/summary`, และคำนวณผลรวม `SUM(duration)` แยกตามพนักงานตามกฎ `R8` |
| `IX_tasks_project_id` | `tasks` | `(project_id)` `WHERE deleted_at IS NULL` | หน้า `/tasks` ที่กรองตามโครงการ และนับ `taskCount`/`totalHours` ของโครงการ |
| `IX_tasks_category_id` | `tasks` | `(category_id)` `WHERE deleted_at IS NULL` | นับ `taskCount` ในหน้า `/categories` และเช็กเงื่อนไขห้ามลบกฎ `C2` |
| `IX_tasks_deleted_at` | `tasks` | `(deleted_at)` `WHERE deleted_at IS NOT NULL` | แยกกลุ่มงานที่ถูกลบออกจาก Global Query Filter (`deleted_at IS NULL`) และตรวจสอบประวัติงานที่ถูกลบ |
| `IX_support_requests_status_created_at` | `support_requests` | `(status, created_at)` | นับจำนวน `pending` สำหรับ Badge แจ้งเตือนและเรียงคำขอล่าสุดในหน้า Admin |
| `IX_support_requests_user_id` | `support_requests` | `(user_id)` | เชื่อมคำขอช่วยเหลือกับข้อมูลพนักงาน (`DisplayName`, `IsActive`) |
| `IX_notifications_user_id_is_read_created_at` | `notifications` | `(user_id, is_read, created_at)` | นับ Unread Count (`is_read = 0`) และดึงรายการแจ้งเตือนล่าสุดของแต่ละผู้ใช้ |

---

## 9. แผนข้อมูลตั้งต้น (Seed Data ตาม B4 + ระบบ Login)

- **ผู้ใช้งาน (3 บัญชี — รหัสผ่าน Hash ด้วย `Pbkdf2PasswordHashService`):**
  - `admin` (`role = admin`) — ผู้ดูแลระบบ จัดการโครงการ/หมวดหมู่และดูภาพรวม
  - `user01` (`role = user`) — พนักงานคนที่ 1
  - `user02` (`role = user`) — พนักงานคนที่ 2
- **โครงการ (3 รายการ):** `BT-HRMS` (`active`), `BT-TASK` (`active`), `BT-OLD` (`completed`)
- **หมวดหมู่ (5 รายการ):** `วิเคราะห์ระบบ / System Analysis`, `พัฒนาระบบ / Development`, `ทดสอบระบบ / Testing`, `ประชุม / Meeting`, `งานเอกสาร/ธุรการ / Admin` *(มี 0 งานเพื่อทดสอบกฎ `C2`)*
- **งาน (24 รายการ):** กระจายในเดือนปัจจุบันและเดือนก่อนหน้า แยกเจ้าของเป็นชุดของ `user01` และชุดของ `user02` ชัดเจน ครอบคลุมครบทุกสถานะ (`active`, `completed`, `pending`, `closed_without_work`) เพื่อทดสอบการแยกงานรายบุคคลหลัง Login
