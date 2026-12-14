# ER Diagram — TodayTask Mini

> **Database Engine:** SQL Server 2022 (Docker)  
> **Primary Key Strategy:** `UNIQUEIDENTIFIER` (`Guid` — สร้างด้วย `Guid.CreateVersion7()` ใน .NET 10) เหมือนกันทุกตาราง  
> **Naming Convention:** `snake_case` ทั้งชื่อตารางและคอลัมน์

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    users {
        uniqueidentifier id PK "UUIDv7, NOT NULL"
        nvarchar username UK "NVARCHAR(50), UNIQUE, NOT NULL"
        nvarchar password_hash "NVARCHAR(255), NOT NULL"
        nvarchar display_name "NVARCHAR(100), NOT NULL"
        varchar role "VARCHAR(20), NOT NULL, user | admin"
        bit is_active "BIT, NOT NULL, DEFAULT 1"
        datetimeoffset created_at "DATETIMEOFFSET(7), NOT NULL"
        nvarchar created_by "NVARCHAR(50), NOT NULL"
        datetimeoffset updated_at "DATETIMEOFFSET(7), NOT NULL"
        nvarchar updated_by "NVARCHAR(50), NOT NULL"
    }

    projects {
        uniqueidentifier id PK "UUIDv7, NOT NULL"
        varchar code UK "VARCHAR(20), UNIQUE, NOT NULL, A-Z 0-9 -"
        nvarchar name "NVARCHAR(120), NOT NULL"
        varchar color "VARCHAR(7), NOT NULL, DEFAULT '#28376E'"
        varchar status "VARCHAR(20), NOT NULL, active | on_hold | completed"
        datetimeoffset created_at "DATETIMEOFFSET(7), NOT NULL"
        nvarchar created_by "NVARCHAR(50), NOT NULL"
        datetimeoffset updated_at "DATETIMEOFFSET(7), NOT NULL"
        nvarchar updated_by "NVARCHAR(50), NOT NULL"
    }

    categories {
        uniqueidentifier id PK "UUIDv7, NOT NULL"
        nvarchar name_th UK "NVARCHAR(100), UNIQUE, NOT NULL"
        nvarchar name_en UK "NVARCHAR(100), UNIQUE, NOT NULL"
        bit is_active "BIT, NOT NULL, DEFAULT 1"
        datetimeoffset created_at "DATETIMEOFFSET(7), NOT NULL"
        nvarchar created_by "NVARCHAR(50), NOT NULL"
        datetimeoffset updated_at "DATETIMEOFFSET(7), NOT NULL"
        nvarchar updated_by "NVARCHAR(50), NOT NULL"
    }

    tasks {
        uniqueidentifier id PK "UUIDv7, NOT NULL"
        uniqueidentifier user_id FK "UNIQUEIDENTIFIER, NOT NULL -> users.id"
        nvarchar title "NVARCHAR(255), NOT NULL"
        nvarchar description "NVARCHAR(2000), NULL"
        date task_date "DATE, NOT NULL (date only, no time)"
        decimal duration "DECIMAL(5,2), NOT NULL, DEFAULT 0.00"
        uniqueidentifier project_id FK "UNIQUEIDENTIFIER, NOT NULL -> projects.id"
        uniqueidentifier category_id FK "UNIQUEIDENTIFIER, NOT NULL -> categories.id"
        datetimeoffset completed_at "DATETIMEOFFSET(7), NULL"
        datetimeoffset deleted_at "DATETIMEOFFSET(7), NULL (Soft Delete R10/R11)"
        nvarchar delete_reason "NVARCHAR(500), NULL (min 10 chars when deleted)"
        varchar closed_without_work_reason_code "VARCHAR(30), NULL (Bonus #46)"
        nvarchar closed_without_work_note "NVARCHAR(500), NULL (Bonus #46)"
        datetimeoffset created_at "DATETIMEOFFSET(7), NOT NULL"
        nvarchar created_by "NVARCHAR(50), NOT NULL"
        datetimeoffset updated_at "DATETIMEOFFSET(7), NOT NULL"
        nvarchar updated_by "NVARCHAR(50), NOT NULL"
    }

    support_requests {
        uniqueidentifier id PK "UUIDv7, NOT NULL"
        uniqueidentifier user_id FK "UNIQUEIDENTIFIER, NULL -> users.id"
        nvarchar username "NVARCHAR(50), NOT NULL"
        varchar request_type "VARCHAR(30), NOT NULL, forgot_password | account_issue | other"
        nvarchar contact_info "NVARCHAR(120), NULL"
        nvarchar message "NVARCHAR(500), NULL"
        nvarchar requested_password_hash "NVARCHAR(255), NULL (PBKDF2 hash)"
        varchar status "VARCHAR(20), NOT NULL, pending | resolved"
        nvarchar resolution_note "NVARCHAR(255), NULL"
        nvarchar resolved_by "NVARCHAR(50), NULL"
        datetimeoffset resolved_at "DATETIMEOFFSET(7), NULL"
        datetimeoffset created_at "DATETIMEOFFSET(7), NOT NULL"
        datetimeoffset updated_at "DATETIMEOFFSET(7), NOT NULL"
    }

    notifications {
        uniqueidentifier id PK "UUIDv7, NOT NULL"
        uniqueidentifier user_id FK "UNIQUEIDENTIFIER, NOT NULL -> users.id"
        varchar type "VARCHAR(40), NOT NULL"
        nvarchar title "NVARCHAR(150), NOT NULL"
        nvarchar message "NVARCHAR(500), NOT NULL"
        nvarchar link_url "NVARCHAR(255), NULL"
        uniqueidentifier reference_id "UNIQUEIDENTIFIER, NULL"
        bit is_read "BIT, NOT NULL, DEFAULT 0"
        datetimeoffset read_at "DATETIMEOFFSET(7), NULL"
        datetimeoffset created_at "DATETIMEOFFSET(7), NOT NULL"
    }

    users ||--o{ tasks : "owns (1:N)"
    users |o--o{ support_requests : "submits (0..1:N)"
    users ||--o{ notifications : "receives (1:N)"
    projects ||--o{ tasks : "contains (1:N)"
    categories ||--o{ tasks : "categorizes (1:N)"
```

---

## 2. สรุปความสัมพันธ์ (Relationships & Delete Behavior)

| ความสัมพันธ์ | Cardinality | Foreign Key | On Delete | เหตุผลตาม Business Rules |
|---|---|---|---|---|
| `users` → `tasks` | `1 : N` | `tasks.user_id → users.id` | `NO ACTION` | งานแต่ละชิ้นต้องมีเจ้าของชัดเจนเพื่อแยกข้อมูลรายพนักงาน 100% และห้ามลบบัญชีผู้ใช้ที่มีประวัติงานอยู่ (ให้ปิดใช้งาน `is_active = 0` แทน) |
| `projects` → `tasks` | `1 : N` | `tasks.project_id → projects.id` | `NO ACTION` | งาน 1 ชิ้นสังกัด 1 โครงการ (`B1`) และห้ามลบโครงการ (`P3`) |
| `categories` → `tasks` | `1 : N` | `tasks.category_id → categories.id` | `NO ACTION` | งาน 1 ชิ้นสังกัด 1 หมวดหมู่ (`B1`) และห้ามลบหมวดหมู่ที่มีงานใช้อยู่ (`C2` — ป้องกันระดับ DB เพิ่มเติมจาก Application Service) |
| `users` → `support_requests` | `0..1 : N` | `support_requests.user_id → users.id` | `NO ACTION` | คำขอช่วยเหลือ/แจ้งลืมรหัสผ่านจะผูก `user_id` เมื่อพบ `username` ที่ตรงกันในระบบ และเป็น `NULL` ได้กรณีพิมพ์ชื่อผู้ใช้ไม่ตรงเพื่อไม่ให้เดาบัญชีที่มีอยู่ (Anti-enumeration) |
| `users` → `notifications` | `1 : N` | `notifications.user_id → users.id` | `NO ACTION` | กล่องแจ้งเตือนรายบุคคล (`user_id`) แยกสิทธิ์การมองเห็นและการกดอ่านตามผู้ใช้แต่ละคน |

---

## 3. เช็กลิสต์ข้อกำหนดออกแบบ B2 (ครบทั้ง 9 ข้อ)

1. **PK ชนิดเดียวกันทั้งระบบ:** ทุกตาราง (`users`, `projects`, `categories`, `tasks`, `support_requests`, `notifications`) ใช้ `UNIQUEIDENTIFIER` (`Guid` UUIDv7)
2. **มี Foreign Key จริง:** บังคับ `FK_tasks_users_user_id`, `FK_tasks_projects_project_id`, `FK_tasks_categories_category_id`, `FK_support_requests_users_user_id` และ `FK_notifications_users_user_id` ในฐานข้อมูล
3. **Audit Columns ครบทุกตารางหลัก:** มี `created_at`, `created_by`, `updated_at`, `updated_by` ทั้ง 4 ตาราง
4. **ไม่ลบจริงในข้อมูลสำคัญ:** `users` ปิดใช้งานด้วย `is_active = 0` แทนการลบเพื่อรักษาประวัติงาน, `projects` เปลี่ยน `status` แทนการลบ (`P3`), `tasks` ใช้ Soft Delete ผ่าน `deleted_at` + `delete_reason` (`R10`/`R11`), ลบจริงเฉพาะ `categories` ที่ไม่มีงานใช้งาน (`C2`)
5. **Unique Constraint ใน DB:** `UX_users_username`, `UX_projects_code` (`P1`), `UX_categories_name_th` และ `UX_categories_name_en` (`C1`)
6. **ชนิดข้อมูลเหมาะสม:** `duration` ใช้ `DECIMAL(5,2)` (ไม่ใช้ `FLOAT`), `task_date` ใช้ `DATE` (ไม่มีเวลา)
7. **Index ตามการ Query จริง:** Filtered Indexes สำหรับ `/today`, `/tasks`, `/categories`, และการรวมชั่วโมงรายวัน `R8` (รายละเอียดอยู่ใน [`docs/db-decisions.md`](./db-decisions.md))
8. **ไม่มีคอลัมน์ `status` ในตาราง `tasks`:** คำนวณสถานะ 4 ค่า (`closed_without_work`, `completed`, `pending`, `active`) จากคอลัมน์อื่น (รายละเอียดอยู่ใน [`docs/data-dictionary.md`](./data-dictionary.md))
9. **รูปแบบการตั้งชื่อสม่ำเสมอ:** ใช้ `snake_case` ทั้งชื่อตาราง คอลัมน์ และ Constraint/Index ตลอดทั้งระบบ
