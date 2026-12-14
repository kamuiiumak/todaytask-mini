# Database Design Decisions — TodayTask Mini

เอกสารนี้อธิบายเหตุผลทางเทคนิคในการออกแบบฐานข้อมูลสำหรับ **TodayTask Mini** เพื่อใช้ประกอบการ Review ก่อนเริ่มพัฒนาฝั่ง Backend (`todaytask-mini-api`)

---

## 1. เหตุผลที่เลือก Database Engine: **SQL Server 2022 (ใน Docker)**

- **Official Provider สำหรับ .NET 10 / EF Core 10:** ใช้ `Microsoft.EntityFrameworkCore.SqlServer` ที่พัฒนาและอัปเดตพร้อมกับ .NET 10 โดยตรง ลดความเสี่ยงปัญหาความเข้ากันได้ของ third-party provider
- **รองรับ Filtered Index (`WHERE deleted_at IS NULL`):** เหมาะกับระบบที่มี Soft Delete (`R11`) เพราะช่วยให้ Index บนตาราง `tasks` เก็บเฉพาะงานที่ยังไม่ถูกลบ ขนาดเล็กลง และค้นหาเร็วขึ้น *(MySQL ไม่รองรับ Filtered Index โดยตรง)*
- **รองรับ `DATETIMEOFFSET(7)` เต็มรูปแบบ:** เก็บเวลาพร้อม Timezone (`+07:00`) ตรงตามตัวอย่าง `completedAt` ในสัญญา A5 (`"2026-12-02T16:30:00+07:00"`)
- **เทียบกับ MySQL:** แม้ MySQL จะกิน RAM ใน Docker น้อยกว่า แต่ SQL Server เข้ากับ EF Core + Filtered Index + `DATETIMEOFFSET` ของระบบนี้ได้ลงตัวกว่า

---

## 2. เหตุผลที่เลือกชนิด `id`: **`UNIQUEIDENTIFIER` (`Guid` — UUIDv7)**

- **ตรงตาม API Contract (A5) และ Frontend:** ในโจทย์หน้า 4 ตัวอย่าง `TaskDto` แสดง `"id": "3f2c..."` และฝั่ง Angular (`todaytask-mini-web`) ออกแบบ DTO เป็น `string` ไว้แล้ว จึงใช้ร่วมกันได้ทันทีโดยไม่ต้องเปลี่ยนสัญญา
- **ใช้ `Guid.CreateVersion7()` (UUIDv7) ใน .NET 10:** แก้ปัญหาจุดอ่อนของ `Guid` แบบสุ่ม (`UUIDv4`) ที่มักทำให้ B-Tree Clustered Index เกิด Fragmentation/Page Split — เพราะ **UUIDv7 เรียงลำดับตามเวลา (Time-ordered)** จึง insert ต่อท้าย B-Tree ได้ใกล้เคียง `int` แต่ยังได้ข้อดีด้านความไม่ซ้ำระดับระบบกระจายและไม่เปิดเผยจำนวนรายการ (ID Enumeration)
- **เป็นชนิดเดียวกันทุกตาราง (B2.1):** ทั้ง `users`, `projects`, `categories`, `tasks`, `support_requests`, `notifications` ใช้ `UNIQUEIDENTIFIER` เหมือนกันทั้งหมด (รวมถึง Foreign Key `tasks.user_id`, `support_requests.user_id`, และ `notifications.user_id` ที่เชื่อมกับ `users.id`)

---

## 3. เหตุผลการตั้งชื่อและชนิดข้อมูลสำคัญ (B2.6, B2.8, B2.9)

- **การตั้งชื่อ `snake_case`:** เลือก `snake_case` ทั้งชื่อตารางและคอลัมน์ (`tasks`, `task_date`, `created_at`, `deleted_at`) ให้ตรงกับตัวอย่างคอลัมน์ในโจทย์ข้อ B2.3 และเป็นมาตรฐาน DB ที่อ่านง่ายแยกคำชัดเจน
- **ชั่วโมงใช้ `DECIMAL(5,2)` แทน `FLOAT`:**
  - กฎ `R5` ระบุ step ทีละ `0.25` ชม. และกฎ `R8` บวกชั่วโมงรวมไม่เกิน `14` ชม./วัน
  - ชนิด `FLOAT` เป็นเลขฐาน 2 (Binary Floating Point) อาจเกิดความคลาดเคลื่อนเวลาบวกทศนิยมซ้ำๆ เช่น `0.25 + ...` จึงต้องใช้ `DECIMAL(5,2)` ที่เก็บค่าแม่นยำ 100%
- **วันที่งานใช้ `DATE` (ไม่มีเวลา):** `task_date` ใช้เปรียบเทียบรายวัน (`/today?date=...`) และเปรียบเทียบ `task_date < วันนี้` เพื่อหาสถานะ `pending` การใช้ `DATE` จึงไม่มีปัญหา timezone หรือเศษเวลาตอน query ช่วงเดือน
- **ไม่มีคอลัมน์ `status` ในตาราง `tasks`:** เพราะสถานะ `pending` ขึ้นอยู่กับ "วันที่ปัจจุบัน" ที่เปลี่ยนไปทุกเที่ยงคืน หากเก็บ `status` ลง DB จะทำให้ข้อมูลค้าง (`active` → `pending`) เกิดความไม่สอดคล้องได้เมื่อข้ามวัน การคำนวณจาก `closed_without_work_reason_code`, `completed_at`, และ `task_date` จึงถูกต้องเสมอ

---

## 4. วิธีทำ Soft Delete และการจัดการวงจรชีวิตข้อมูล (B2.4, R10–R11, P3, C2)

| ตาราง | การลบข้อมูล | วิธีออกแบบใน DB & Backend |
|---|---|---|
| **`users`** | **ห้ามลบจริง (`is_active = 0`)** | เก็บสถานะ `is_active` (`BIT`, default `1`) ใช้ปิดการใช้งานบัญชีแทนการลบ และมี FK `ON DELETE NO ACTION` เพื่อป้องกันการทำลายประวัติงานของพนักงาน |
| **`tasks`** | **Soft Delete (`R10`/`R11`)** | เก็บ `deleted_at` (`DATETIMEOFFSET(7)` NULL) และ `delete_reason` (`NVARCHAR(500)` NULL, บังคับ ≥ 10 ตัวอักษรใน Service) พร้อมตั้ง **EF Core Global Query Filter** `.HasQueryFilter(t => t.DeletedAt == null)` เพื่อให้งานที่ถูกลบหายไปจากทุกหน้าจอ ทุก Summary และไม่ถูกนับในชั่วโมงรวม `R8` |
| **`projects`** | **ห้ามลบ (`P3`)** | ไม่มีคอลัมน์ `deleted_at` และไม่มี endpoint `DELETE` ให้เปลี่ยน `status` เป็น `on_hold` หรือ `completed` แทน และใช้ FK `ON DELETE NO ACTION` กันลบในระดับ DB |
| **`categories`** | **Hard Delete ได้เมื่อไร้การใช้งาน (`C2`)** | ถ้า `taskCount === 0` ลบแถวออกจาก DB ได้จริง; ถ้ายังมีงานใช้อยู่ Service คืน `409 Conflict` และ DB มี FK `ON DELETE NO ACTION` กันอีกชั้น (แนะนำให้ผู้ใช้กดปิด `is_active = 0` แทน) |
| **`support_requests`** | **เก็บประวัติคำขอ (`resolved`)** | เปลี่ยน `status` จาก `pending` เป็น `resolved` พร้อมบันทึก `resolved_by` และ `resolved_at` เพื่อให้ Admin ตรวจสอบย้อนหลังได้ |
| **`notifications`** | **เก็บประวัติการอ่าน (`is_read`, `read_at`)** | ผูกตาม `user_id` และบังคับความสอดคล้องของสถานะอ่านด้วย `CK_notifications_read_consistency` (ไม่ลบเมื่ออ่านแล้วเพื่อให้ดูย้อนหลังได้) |

**แยกชัดจาก Bonus ข้อ 46 (`closed_without_work`):**  
- **ลบงาน (`DELETE /api/tasks/{id}`):** อัปเดต `deleted_at` + `delete_reason` → งาน **หายไปจากทุกหน้า** และ **ไม่นับชั่วโมงรวม** (`R11`)
- **ปิดงาน 0 ชม. (`closed_without_work`):** `deleted_at` ยังเป็น `NULL` แต่เก็บ `closed_without_work_reason_code` (+ `closed_without_work_note`) → งาน **ยังแสดงในหน้า `/today` และ `/tasks`** ในสถานะ `"ปิดโดยไม่ได้ทำ"` (`A4` ลำดับที่ 1)

---

## 5. Index ที่ใส่และเหตุผล (ผูกกับ Query จริงของระบบ)

```sql
-- 1. บังคับ username ห้ามซ้ำ และ Index ช่วยตรวจบัญชีตาม Role/สถานะใช้งาน
CREATE UNIQUE INDEX UX_users_username ON users (username);
CREATE INDEX IX_users_role_active ON users (role, is_active);

-- 2. บังคับรหัสโครงการห้ามซ้ำ (P1)
CREATE UNIQUE INDEX UX_projects_code ON projects (code);

-- 3. กรองสถานะโครงการ (P4 / GET /api/projects?status=active)
CREATE INDEX IX_projects_status ON projects (status);

-- 4. บังคับชื่อหมวดหมู่ไทย-อังกฤษห้ามซ้ำ (C1)
CREATE UNIQUE INDEX UX_categories_name_th ON categories (name_th);
CREATE UNIQUE INDEX UX_categories_name_en ON categories (name_en);

-- 5. โหลดหมวดหมู่ที่เปิดใช้งานในฟอร์มเพิ่ม/แก้งาน (C3 / GET /api/categories?activeOnly=true)
CREATE INDEX IX_categories_is_active ON categories (is_active);

-- 6. หน้า /today, /api/tasks/summary, เช็กชั่วโมงรวมรายวัน R8 แยกตามเจ้าของงาน (user_id)
CREATE INDEX IX_tasks_user_id_task_date_active
    ON tasks (user_id, task_date)
    INCLUDE (duration, completed_at, closed_without_work_reason_code, project_id, category_id)
    WHERE deleted_at IS NULL;

-- 7. หน้า /tasks เมื่อกรองตามโครงการ และนับ taskCount/totalHours ของโครงการ
CREATE INDEX IX_tasks_project_id
    ON tasks (project_id)
    WHERE deleted_at IS NULL;

-- 8. หน้า /categories สำหรับนับ taskCount และตรวจสอบกฎห้ามลบ C2
CREATE INDEX IX_tasks_category_id
    ON tasks (category_id)
    WHERE deleted_at IS NULL;

-- 9. แยกงานที่ถูกลบออกจาก Global Query Filter (deleted_at IS NULL)
CREATE INDEX IX_tasks_deleted_at
    ON tasks (deleted_at)
    WHERE deleted_at IS NOT NULL;

-- 10. คำขอช่วยเหลือ: นับ Badge 'pending' และเรียงคำขอล่าสุดในหน้า Admin
CREATE INDEX IX_support_requests_status_created_at ON support_requests (status, created_at);
CREATE INDEX IX_support_requests_user_id ON support_requests (user_id);

-- 11. การแจ้งเตือน: นับจำนวนที่ยังไม่อ่านและเรียงแจ้งเตือนล่าสุดของแต่ละผู้ใช้
CREATE INDEX IX_notifications_user_id_is_read_created_at
    ON notifications (user_id, is_read, created_at);
```

**สรุปเหตุผลสำคัญของ Filtered Index:**  
เนื่องจากทุก Query ปกติของระบบมี `WHERE deleted_at IS NULL` (ผ่าน EF Core Global Query Filter) การระบุเงื่อนไขเดียวกันใน Filtered Index ทำให้ SQL Server เลือกใช้ Index เหล่านี้ได้แม่นยำ และ `INCLUDE (duration, completed_at, closed_without_work_reason_code, project_id, category_id)` ใน `IX_tasks_user_id_task_date_active` ช่วยให้การคำนวณสรุปรายวันและ `SUM(duration)` สำหรับกฎ `R8` ของพนักงานแต่ละคนไม่ต้องกลับไปอ่านตารางหลัก (Index-only / Covering)

---

## 6. การออกแบบระบบ Login (JWT), Role (`user`/`admin`) และการแยกงานพนักงาน

- **JWT ใน `HttpOnly` Cookie (`SameSite=Lax`) + ตรวจสถานะจริงทุก Request:** ออก JWT ผ่าน `Set-Cookie` (`HttpOnly`) โดยไม่เก็บ Token ใน `localStorage` และมี `AuthSessionValidator` ใน `JwtBearerEvents.OnTokenValidated` ตรวจ `is_active` + `sec_stamp` จากตาราง `users` ทำให้บัญชีที่ถูกปิดใช้งานหรือรีเซ็ตรหัสผ่านหลุดจากระบบทันทีโดยไม่ต้องรอ Token หมดอายุ
- **เก็บรหัสผ่านเฉพาะ Hash (`password_hash`):** ใช้ `Pbkdf2PasswordHashService` (PBKDF2-SHA256 100,000 รอบ พร้อม Salt สุ่ม 16 ไบต์รายบุคคล) ไม่เก็บ Plain Text Password ลงฐานข้อมูลเด็ดขาด และเข้ารหัสรหัสผ่านด้วย RSA-OAEP-256 ระหว่างทางก่อนส่งเข้า API
- **แยก `tasks.user_id` (`UNIQUEIDENTIFIER` FK) ออกจาก `created_by` (`NVARCHAR(50)`):**
  - `tasks.user_id` ทำหน้าที่เป็น **เจ้าของงานตัวจริง** เชื่อม FK กับ `users.id` และวางเป็นคอลัมน์นำหน้าใน `IX_tasks_user_id_task_date_active (user_id, task_date)`
  - `TaskService` ดึง `user_id` จาก JWT Claim ของผู้ล็อกอินเท่านั้น (ไม่รับ `userId` จาก Client) ป้องกันการแอบดู/แก้ไขข้ามพนักงาน (IDOR — หากเรียกข้ามคนจะคืน `404`) และคำนวณเพดาน 9 / 14 ชม. แยกตามรายบุคคล
- **ขอบเขตระหว่าง `user` กับ `admin` บนฐานข้อมูลร่วม:**
  - `projects` และ `categories` เป็น Master Data ส่วนกลาง — `user` อ่านได้เฉพาะที่ใช้เลือกใน Dropdown ส่วน `POST / PUT / DELETE` จำกัดเฉพาะ `role = 'admin'`
  - ตัวเลข `taskCount` และ `totalHours` บนหน้าจัดการ Master Data ของ `admin` นับรวมจากงานของพนักงานทุกคน เพื่อบังคับใช้กฎ `C2` (ห้ามลบหมวดหมู่ที่มีพนักงานใช้งานอยู่) ได้ถูกต้องทั้งระบบ

---

## 7. การออกแบบตาราง `support_requests` (คำขอช่วยเหลือและแจ้งเตือน Admin)

- **เชื่อม `user_id` แบบ Nullable FK (`0..1 : N`):** เมื่อผู้ใช้ที่ยังไม่ล็อกอินส่งคำขอจากหน้า `/login` ระบบจะค้นหา `users` ด้วย `username` — หากตรงกันจะผูก `user_id` ให้อัตโนมัติ (เพื่อให้ Admin กด **"รีเซ็ตรหัสผ่าน"** จากรายการคำขอได้ทันที) แต่หากไม่พบชื่อผู้ใช้จะบันทึก `user_id = NULL` เพื่อให้ Admin ตรวจสอบได้
- **ป้องกันการเดาชื่อผู้ใช้ (Anti-Username Enumeration):** `POST /api/support-requests` ตอบกลับด้วยข้อความกลาง `"ส่งคำขอถึงผู้ดูแลระบบเรียบร้อยแล้ว"` เหมือนกันทุกกรณี ไม่เปิดเผยว่าชื่อผู้ใช้ที่กรอกมีบัญชีอยู่ในระบบหรือไม่
- **เก็บเฉพาะ Hash ของรหัสผ่านที่ขอเปลี่ยน (`requested_password_hash`):** รหัสผ่านใหม่ที่ผู้แจ้งกรอกมาจะถูกเข้ารหัส RSA-OAEP-256 ก่อนส่ง และ Backend แปลงเป็น PBKDF2-SHA256 Hash เก็บใน `requested_password_hash` (Admin มองไม่เห็นรหัสผ่านจริง ต้องกดยืนยันผ่าน Confirm Dialog และไม่อนุญาตให้อนุมัติเปลี่ยนรหัสผ่านบัญชี `admin` จากคำขอสาธารณะ โดยระบบจะนำ Hash ไปอัปเดตลง `users.password_hash` แล้วล้างคอลัมน์นี้เป็น `NULL` ทันทีเมื่อ Admin กดอนุมัติ)
- **แจ้งเตือนแบบ Live Badge + Rate Limiting:** Index `IX_support_requests_status_created_at (status, created_at)` ช่วยให้ Backend นับจำนวน `status = 'pending'` ได้รวดเร็ว เพื่อแสดงตัวเลข Badge สีแดงบนเมนู **คำขอช่วยเหลือ** ของ Admin พร้อมจำกัดความถี่การส่งคำขอสาธารณะ (`/login`, `/register`, `/support-requests`) ด้วย Rate Limiter (`429`)

---

## 8. การออกแบบตาราง `notifications` (ระบบแจ้งเตือนในแอป)

- **กล่องแจ้งเตือนรายบุคคล (`user_id` FK):** แยกแจ้งเตือนของแต่ละผู้ใช้ (`user` หรือ `admin`) อย่างอิสระ และใช้ `ON DELETE NO ACTION` ร่วมกับนโยบายไม่ลบบัญชี (`is_active = 0`)
- **ความสอดคล้องของสถานะการอ่าน (`CK_notifications_read_consistency`):** บังคับระดับ DB ว่าถ้า `is_read = 0` ค่า `read_at` ต้องเป็น `NULL` และเมื่ออ่านแล้ว (`is_read = 1`) ต้องมีเวลา `read_at` กำกับเสมอ
- **รองรับการลิงก์กลับต้นเรื่อง (`link_url` + `reference_id`):** เก็บทั้ง URL ปลายทางและรหัสอ้างอิง เพื่อให้กดจากกระดิ่งแจ้งเตือนแล้วพาไปหน้าที่เกี่ยวข้องได้ทันที (เช่น `/support-requests`, `/users`, `/tasks?status=pending`)
- **Index `IX_notifications_user_id_is_read_created_at (user_id, is_read, created_at)`:** ใช้คอลัมน์เดียวรองรับทั้งการนับ Badge ที่ยังไม่อ่าน (`WHERE user_id = @uid AND is_read = 0`) และการดึงแจ้งเตือนล่าสุดเรียงตามเวลา
