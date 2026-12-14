# TodayTask Mini

ระบบบันทึกและติดตามงานประจำวัน (Daily Task Tracker) แยกโปรเจกต์ออกเป็น 2 ส่วนสื่อสารกันผ่าน REST API:

- **`todaytask-mini-web/`** — Frontend (Angular 22 + Angular Material, Port `4200`)
- **`todaytask-mini-api/`** — Backend (.NET 10 Web API + EF Core, Port `5000`, Swagger ที่ `/swagger`)
- **`docs/`** — เอกสารออกแบบฐานข้อมูล (`er-diagram.md`, `data-dictionary.md`, `db-decisions.md`)

---

## ความปลอดภัยและการแยกสิทธิ์ (Auth & Security)

- **แยกบทบาท `user` และ `admin` ชัดเจน**
  - **พนักงาน (`user`):** เห็นเฉพาะเมนู **วันนี้ (`/today`)** และ **งานทั้งหมด (`/tasks`)** และเข้าถึงข้อมูลได้เฉพาะงานของตนเองเท่านั้น (สามารถส่งคำขอช่วยเหลือ/แจ้งลืมรหัสผ่านจากหน้า Login ได้)
  - **ผู้ดูแลระบบ (`admin`):** เห็นเมนูงานส่วนตัว + เมนู **จัดการโครงการ (`/projects`)**, **หมวดหมู่งาน (`/categories`)**, **จัดการผู้ใช้งาน (`/users`)** และ **คำขอช่วยเหลือ (`/support-requests`)** พร้อม Badge แจ้งเตือนคำขอที่รอดำเนินการ เพื่อช่วยรีเซ็ตรหัสผ่านให้พนักงานหรือเปิด/ปิดบัญชี
- **เข้ารหัสรหัสผ่านก่อนส่ง (RSA-OAEP-256):** Frontend ดึง Public Key จาก `GET /api/auth/public-key` แล้วเข้ารหัสรหัสผ่านด้วย Web Crypto API (`crypto.subtle`) ทั้งตอนเข้าสู่ระบบ สมัครสมาชิก เปลี่ยนรหัสผ่าน และ Admin รีเซ็ตรหัสผ่าน (ไม่ส่งรหัสผ่านธรรมดาใน Payload)
- **เก็บรหัสผ่านแบบ PBKDF2-SHA256:** Hash ด้วย salt แบบสุ่ม 100,000 รอบ ไม่เก็บรหัสผ่านจริงในฐานข้อมูล
- **JWT ใน `HttpOnly` Cookie (`SameSite=Lax`):** Backend ออก JWT ผ่าน `Set-Cookie` (`HttpOnly`) โดยไม่คืน `accessToken` ใน JSON Response และไม่เก็บ Token ใน `localStorage`

---

## บัญชีทดสอบสำหรับโหมด Development (Dev Seed Accounts)

> **หมายเหตุ:** บัญชีด้านล่างถูกสร้างอัตโนมัติโดย [`DbSeeder.cs`](todaytask-mini-api/src/TodayTaskMini.Api/Data/DbSeeder.cs) **เฉพาะเมื่อรันในโหมด `Development` และฐานข้อมูลยังว่างอยู่เท่านั้น** และไม่ได้แสดงปุ่มหรือคำใบ้ไว้บนหน้าเว็บ

| Username | Password | Role | สิทธิ์การใช้งาน |
|---|---|---|---|
| `admin` | `Admin@1234` | `admin` | ผู้ดูแลระบบ (เข้าได้ทุกเมนู รวมถึงจัดการโครงการและหมวดหมู่) |
| `user01` | `User@1234` | `user` | พนักงาน (เห็นเฉพาะเมนู `วันนี้` และ `งานทั้งหมด` ของตนเอง) |
| `user02` | `User@1234` | `user` | พนักงาน (ใช้ทดสอบการแยกข้อมูลงานระหว่างพนักงานคนละคน) |

> สามารถสมัครบัญชีพนักงาน (`user`) เพิ่มเติมได้ทันทีที่หน้า `/register` (บัญชีที่สมัครเองจะได้รับสิทธิ์ `user` เสมอ)

---

## ขั้นตอนการติดตั้งและรันระบบ (Quick Start)

### 1. สตาร์ต SQL Server 2022 บน Docker
สร้างหรือสตาร์ต container SQL Server (เปลี่ยน `<YOUR_SA_PASSWORD>` เป็นรหัสผ่านที่ตรงตามเงื่อนไข SQL Server เช่น มีตัวใหญ่/เล็ก/ตัวเลข/อักขระพิเศษ ความยาว ≥ 8 ตัวอักษร):

```powershell
docker run -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=<YOUR_SA_PASSWORD>" -p 1433:1433 --name todaytask-sqlserver -d mcr.microsoft.com/mssql/server:2022-latest
```

*(หากมี container อยู่แล้ว ใช้ `docker start todaytask-sqlserver`)*

### 2. ตั้งค่า Backend (`appsettings.Development.json`)
คัดลอกไฟล์ตัวอย่าง [`appsettings.Development.example.json`](todaytask-mini-api/src/TodayTaskMini.Api/appsettings.Development.example.json) เป็น `appsettings.Development.json` ในโฟลเดอร์เดียวกัน (ไฟล์นี้ถูกตั้งไว้ใน `.gitignore` แล้ว ไม่ถูก commit ขึ้น Git):

```powershell
cd todaytask-mini-api
Copy-Item src\TodayTaskMini.Api\appsettings.Development.example.json src\TodayTaskMini.Api\appsettings.Development.json
```

จากนั้นเปิด `src\TodayTaskMini.Api\appsettings.Development.json` แล้วแก้ไขค่า 2 จุด:
- `<YOUR_SA_PASSWORD>` → ให้ตรงกับรหัส `MSSQL_SA_PASSWORD` ที่ตั้งในข้อ 1
- `<YOUR_JWT_SECRET_KEY_AT_LEAST_32_CHARS>` → คีย์ลับสำหรับเซ็น JWT (ความยาวอย่างน้อย 32 ตัวอักษร)

### 3. สร้างฐานข้อมูลและรัน Backend API

```powershell
cd todaytask-mini-api
dotnet ef database update --project src\TodayTaskMini.Api
dotnet run --project src\TodayTaskMini.Api
```

- API จะทำงานที่ `http://localhost:5000` (Swagger UI: `http://localhost:5000/swagger`)
- เมื่อรันในโหมด `Development` ครั้งแรก ระบบจะ Seed ข้อมูลตั้งต้น (`admin`, `user01`, `user02`, โครงการ, หมวดหมู่ และงานตัวอย่าง 24 รายการ) ให้อัตโนมัติ

### 4. ติดตั้งแพ็กเกจและรัน Frontend (เปิด PowerShell อีกหน้าต่าง)

```powershell
cd todaytask-mini-web
npm.cmd install
npm.cmd start
```

- เปิดเบราว์เซอร์ไปที่ `http://localhost:4200` (Angular Dev Proxy ส่งต่อ `/api/*` ไปที่ `http://127.0.0.1:5000` ให้อัตโนมัติ)

---

## คำสั่งรัน Unit Tests

**Backend (.NET xUnit):**
```powershell
cd todaytask-mini-api
dotnet test
```

**Frontend (Angular Vitest):**
```powershell
cd todaytask-mini-web
npm.cmd test -- --watch=false
```
