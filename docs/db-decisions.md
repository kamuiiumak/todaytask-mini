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
- **เป็นชนิดเดียวกันทุกตาราง (B2.1):** ทั้ง `users`, `projects`, `categories`, `tasks` ใช้ `UNIQUEIDENTIFIER` เหมือนกันทั้งหมด (รวมถึง Foreign Key `tasks.user_id` ที่เชื่อมกับ `users.id` ก็ใช้ `UNIQUEIDENTIFIER` ด้วย)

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

**แยกชัดจาก Bonus ข้อ 46 (`closed_without_work`):**  
- **ลบงาน (`DELETE /api/tasks/{id}`):** อัปเดต `deleted_at` + `delete_reason` → งาน **หายไปจากทุกหน้า** และ **ไม่นับชั่วโมงรวม** (`R11`)
- **ปิดงาน 0 ชม. (`closed_without_work`):** `deleted_at` ยังเป็น `NULL` แต่เก็บ `closed_without_work_reason_code` (+ `closed_without_work_reason_note`) → งาน **ยังแสดงในหน้า `/today` และ `/tasks`** ในสถานะ `"ปิดโดยไม่ได้ทำ"` (`A4` ลำดับที่ 1)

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

-- 7. หน้า /tasks เมื่อกรองตามโครงการ + เดือน และเรียงวันที่ (ใช้ project_id นำหน้า task_date DESC)
CREATE INDEX IX_tasks_project_id_task_date_active
    ON tasks (project_id, task_date DESC)
    WHERE deleted_at IS NULL;

-- 8. หน้า /categories สำหรับนับ taskCount และตรวจสอบกฎห้ามลบ C2
CREATE INDEX IX_tasks_category_id_active
    ON tasks (category_id)
    WHERE deleted_at IS NULL;
```

**สรุปเหตุผลสำคัญของ Filtered Index:**  
เนื่องจากทุก Query ปกติของระบบมี `WHERE deleted_at IS NULL` (ผ่าน EF Core Global Query Filter) การระบุเงื่อนไขเดียวกันใน Filtered Index ทำให้ SQL Server เลือกใช้ Index เหล่านี้ได้แม่นยำ และ `INCLUDE (duration, completed_at, closed_without_work_reason_code, project_id, category_id)` ใน `IX_tasks_user_id_task_date_active` ช่วยให้การคำนวณสรุปรายวันและ `SUM(duration)` สำหรับกฎ `R8` ของพนักงานแต่ละคนไม่ต้องกลับไปอ่านตารางหลัก (Index-only / Covering)

---

## 6. การออกแบบระบบ Login (JWT), Role (`user`/`admin`) และการแยกงานพนักงาน

- **Stateless JWT Access Token (ไม่สร้างตาราง `refresh_tokens`):** ใช้ `users` เพียงตารางเดียวแล้วออก JWT Access Token ที่มี Claims (`sub` = `users.id` แบบ UUIDv7, `username`, `display_name`, `role`) เพื่อลดความซับซ้อนของสคีมาในเฟสนี้ โดยยังรักษาความปลอดภัยด้วยลายเซ็นเซิร์ฟเวอร์และวันหมดอายุ (`exp`)
- **เก็บรหัสผ่านเฉพาะ Hash (`password_hash`):** ใช้ `PasswordHasher<User>` (PBKDF2 พร้อม Salt รายบุคคล) ไม่เก็บ Plain Text Password ลงฐานข้อมูลเด็ดขาด
- **แยก `tasks.user_id` (`UNIQUEIDENTIFIER` FK) ออกจาก `created_by` (`NVARCHAR(50)`):**
  - `tasks.user_id` ทำหน้าที่เป็น **เจ้าของงานตัวจริง** เชื่อม FK กับ `users.id` และวางเป็นคอลัมน์นำหน้าใน `IX_tasks_user_id_task_date_active (user_id, task_date)`
  - `TaskService` ดึง `user_id` จาก JWT Claim ของผู้ล็อกอินเท่านั้น (ไม่รับ `userId` จาก Client) ป้องกันการแอบดู/แก้ไขข้ามพนักงาน (IDOR — หากเรียกข้ามคนจะคืน `404`) และคำนวณเพดาน 9 / 14 ชม. แยกตามรายบุคคล
- **ขอบเขตระหว่าง `user` กับ `admin` บนฐานข้อมูลร่วม:**
  - `projects` และ `categories` เป็น Master Data ส่วนกลาง — `user` อ่านได้เฉพาะที่ใช้เลือกใน Dropdown ส่วน `POST / PUT / DELETE` จำกัดเฉพาะ `role = 'admin'`
  - ตัวเลข `taskCount` และ `totalHours` บนหน้าจัดการ Master Data ของ `admin` นับรวมจากงานของพนักงานทุกคน เพื่อบังคับใช้กฎ `C2` (ห้ามลบหมวดหมู่ที่มีพนักงานใช้งานอยู่) ได้ถูกต้องทั้งระบบ
