using Microsoft.EntityFrameworkCore;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Entities;
using TodayTaskMini.Api.Options;

namespace TodayTaskMini.Api.Data;

/// <summary>
/// Idempotent B4 seeder providing realistic Projects, Categories, and 22 Tasks across all 4 statuses.
/// </summary>
public static class DbSeeder
{
    public static async Task SeedAsync(
        AppDbContext db,
        IDateTimeProvider clock,
        AppUserOptions userOptions,
        CancellationToken ct = default)
    {
        if (await db.Projects.AnyAsync(ct)
            || await db.Categories.AnyAsync(ct)
            || await db.Tasks.IgnoreQueryFilters().AnyAsync(ct))
        {
            return;
        }

        var now = clock.UtcNow;
        var today = clock.BangkokToday;
        var userId = userOptions.CurrentUserId;

        var pHrms = new Project
        {
            Id = Guid.CreateVersion7(),
            Code = "BT-HRMS",
            Name = "ระบบทรัพยากรบุคคลกลาง",
            Color = "#28376E",
            Status = ProjectStatuses.Active,
            CreatedAt = now.AddDays(-45),
            CreatedBy = userId,
            UpdatedAt = now.AddDays(-45),
            UpdatedBy = userId
        };

        var pTask = new Project
        {
            Id = Guid.CreateVersion7(),
            Code = "BT-TASK",
            Name = "ระบบ TodayTask Mini",
            Color = "#20A481",
            Status = ProjectStatuses.Active,
            CreatedAt = now.AddDays(-40),
            CreatedBy = userId,
            UpdatedAt = now.AddDays(-40),
            UpdatedBy = userId
        };

        var pOld = new Project
        {
            Id = Guid.CreateVersion7(),
            Code = "BT-OLD",
            Name = "ระบบส่งอีเมลแจ้งเตือนรุ่นเก่า",
            Color = "#64748B",
            Status = ProjectStatuses.Completed,
            CreatedAt = now.AddDays(-90),
            CreatedBy = userId,
            UpdatedAt = now.AddDays(-15),
            UpdatedBy = userId
        };

        db.Projects.AddRange(pHrms, pTask, pOld);

        var cAnalysis = new Category
        {
            Id = Guid.CreateVersion7(),
            NameTh = "วิเคราะห์ระบบ",
            NameEn = "System Analysis",
            IsActive = true,
            CreatedAt = now.AddDays(-60),
            CreatedBy = userId,
            UpdatedAt = now.AddDays(-60),
            UpdatedBy = userId
        };

        var cDev = new Category
        {
            Id = Guid.CreateVersion7(),
            NameTh = "พัฒนาระบบ",
            NameEn = "Development",
            IsActive = true,
            CreatedAt = now.AddDays(-60),
            CreatedBy = userId,
            UpdatedAt = now.AddDays(-60),
            UpdatedBy = userId
        };

        var cTest = new Category
        {
            Id = Guid.CreateVersion7(),
            NameTh = "ทดสอบระบบ",
            NameEn = "Testing",
            IsActive = true,
            CreatedAt = now.AddDays(-60),
            CreatedBy = userId,
            UpdatedAt = now.AddDays(-60),
            UpdatedBy = userId
        };

        var cMeeting = new Category
        {
            Id = Guid.CreateVersion7(),
            NameTh = "ประชุม",
            NameEn = "Meeting",
            IsActive = true,
            CreatedAt = now.AddDays(-60),
            CreatedBy = userId,
            UpdatedAt = now.AddDays(-60),
            UpdatedBy = userId
        };

        // Kept with 0 tasks intentionally so C2 delete verification works out-of-the-box.
        var cAdmin = new Category
        {
            Id = Guid.CreateVersion7(),
            NameTh = "งานเอกสาร/ธุรการ",
            NameEn = "Admin",
            IsActive = true,
            CreatedAt = now.AddDays(-60),
            CreatedBy = userId,
            UpdatedAt = now.AddDays(-60),
            UpdatedBy = userId
        };

        db.Categories.AddRange(cAnalysis, cDev, cTest, cMeeting, cAdmin);

        var firstOfCurrentMonth = new DateOnly(today.Year, today.Month, 1);
        var prevMonthStart = firstOfCurrentMonth.AddMonths(-1);

        TaskItem MakeTask(
            Project project,
            Category category,
            string title,
            string? description,
            DateOnly taskDate,
            decimal duration,
            DateTimeOffset? completedAt = null,
            string? closedCode = null,
            string? closedNote = null)
        {
            return new TaskItem
            {
                Id = Guid.CreateVersion7(),
                UserId = userId,
                ProjectId = project.Id,
                CategoryId = category.Id,
                Title = title,
                Description = description,
                TaskDate = taskDate,
                Duration = duration,
                CompletedAt = completedAt,
                ClosedWithoutWorkReasonCode = closedCode,
                ClosedWithoutWorkNote = closedNote,
                CreatedAt = now.AddDays(-3),
                CreatedBy = userId,
                UpdatedAt = completedAt ?? now.AddDays(-2),
                UpdatedBy = userId
            };
        }

        var tasks = new List<TaskItem>
        {
            // Today: 4 tasks totaling 5.50h (both active and completed)
            MakeTask(
                pTask, cMeeting,
                "Daily Standup และทบทวน Sprint Backlog",
                "ประชุมติดตามความคืบหน้าประจำวันร่วมกับทีม Frontend และ Backend",
                today, 0.50m, now.AddHours(-3)),

            MakeTask(
                pTask, cDev,
                "พัฒนา API Endpoint สำหรับหน้า Work Today",
                "เขียน Controller, Service และ Unit Tests สำหรับ GET /api/tasks/daily และ PATCH /complete",
                today, 2.50m, now.AddHours(-1)),

            MakeTask(
                pHrms, cAnalysis,
                "ออกแบบโครงสร้างสิทธิ์การลางานล่วงหน้า",
                "สรุป flow การอนุมัติใบลา 2 ระดับร่วมกับ HR เพื่อเตรียมทำ API ในรอบถัดไป",
                today, 1.50m),

            MakeTask(
                pTask, cTest,
                "ตรวจสอบ Pagination และ Search ในหน้าประวัติงาน",
                "ทดสอบเคสค้นหาด้วยพารามิเตอร์ q และเรียงลำดับตาม duration จากน้อยไปมาก",
                today, 1.00m),

            // Recent past days (within 5 days): pending & completed & closed_without_work
            MakeTask(
                pHrms, cDev,
                "แก้ไข Bug การคำนวณวันลาพักร้อนสะสมข้ามปี",
                "ตรวจสอบเงื่อนไขตัดรอบสิ้นปีและการปัดเศษทศนิยมของพนักงานรายเดือน",
                today.AddDays(-1), 3.00m), // pending

            MakeTask(
                pTask, cDev,
                "เชื่อม Angular Reactive Form กับ Validation API",
                "จัดการ mapping field errors จาก ProblemDetails มาแสดงใต้ input ของแต่ละฟิลด์",
                today.AddDays(-1), 2.75m, now.AddDays(-1)),

            MakeTask(
                pHrms, cMeeting,
                "ประชุมทบทวนโครงสร้างตารางฐานข้อมูลกับ Senior",
                "นำเสนอ ER Diagram, Data Dictionary และเหตุผลการเลือก Index ต่อหัวหน้าทีม",
                today.AddDays(-2), 1.25m, now.AddDays(-2)),

            MakeTask(
                pTask, cTest,
                "เขียน Test Case ครอบคลุมกฎ R7 และ R8 รายวัน",
                null,
                today.AddDays(-2), 2.00m), // pending

            MakeTask(
                pHrms, cAnalysis,
                "วิเคราะห์ปัญหาคอขวดรายงานเวลาทำงานรายเดือน",
                "ตรวจสอบ Execution Plan ของ query ที่กรองตาม user_id และช่วงวันที่",
                today.AddDays(-3), 2.50m, now.AddDays(-3)),

            MakeTask(
                pTask, cMeeting,
                "หารือรูปแบบ Confirm Modal สำหรับงาน 0 ชั่วโมง",
                "หัวหน้าแจ้งปรับขอบเขตให้ย้ายไปทำรอบหน้าแทน จึงปิดรายการโดยไม่ได้ลงมือทำ",
                today.AddDays(-3), 0.00m, null,
                ClosedWithoutWorkReasonCodes.CancelledByManager,
                "เลื่อนกำหนดการไป Sprint ถัดไปตามมติทีม"),

            MakeTask(
                pHrms, cDev,
                "ปรับปรุง Response DTO ของรายการโครงการ",
                "เพิ่ม taskCount และ totalHours เพื่อให้หน้าตารางโครงการแสดงผลได้ใน call เดียว",
                today.AddDays(-4), 3.50m, now.AddDays(-4)),

            MakeTask(
                pTask, cDev,
                "เพิ่ม Global Exception Handler และ ProblemDetails",
                "รวมศูนย์การแปลง Business Exception เป็น HTTP 400/404/409/500 ภาษาไทย",
                today.AddDays(-4), 1.50m), // pending

            MakeTask(
                pHrms, cTest,
                "ทดสอบ Soft Delete พร้อมเหตุผลการลบอย่างน้อย 10 ตัวอักษร",
                null,
                today.AddDays(-5), 1.75m, now.AddDays(-5)),

            MakeTask(
                pTask, cAnalysis,
                "สรุปรายการ API Endpoints ของเฟสแรก",
                "ทวน path, query parameters และ response model ให้ตรงกับหน้าจอ Angular",
                today.AddDays(-6), 2.25m, now.AddDays(-6)),

            MakeTask(
                pHrms, cDev,
                "เตรียม Seed Script ข้อมูลตั้งต้น 3 โครงการ 5 หมวดหมู่",
                null,
                today.AddDays(-7), 0.00m, null,
                ClosedWithoutWorkReasonCodes.InsufficientTime,
                "ติดงานด่วนแก้ไขระบบเงินเดือนช่วงปลายสัปดาห์"),

            // Previous month tasks (ensures month filter & BT-OLD history are richly populated)
            MakeTask(
                pOld, cDev,
                "ปิดงานปรับปรุง Template อีเมลแจ้งเตือนรอบบิล",
                "ย้าย template ทั้งหมดเข้าระบบใหม่และทดสอบการแสดงผลบน Outlook กับ Gmail",
                prevMonthStart.AddDays(2), 4.00m, now.AddDays(-25)),

            MakeTask(
                pOld, cTest,
                "ทดสอบ UAT ระบบส่งอีเมลก่อนปิดโครงการ BT-OLD",
                "ตรวจรับผลทดสอบกับผู้ใช้ปลายทางครบทุกเคสก่อนเปลี่ยนสถานะโครงการเป็น completed",
                prevMonthStart.AddDays(5), 3.50m, now.AddDays(-22)),

            MakeTask(
                pHrms, cMeeting,
                "Kick-off โครงการยกระดับโมดูลบริหารเวลา",
                "กำหนดเป้าหมาย ขอบเขตงาน และผู้รับผิดชอบในแต่ละส่วนของระบบ HRMS",
                prevMonthStart.AddDays(8), 2.00m, now.AddDays(-20)),

            MakeTask(
                pTask, cAnalysis,
                "สำรวจ UI และ User Flow ของ TodayTask เวอร์ชันเดิม",
                "จดบันทึกปัญหาการใช้งานเดิมเพื่อปรับ UX ใน Angular 22 ให้กรอกงานได้เร็วขึ้น",
                prevMonthStart.AddDays(11), 3.25m, now.AddDays(-18)),

            MakeTask(
                pHrms, cDev,
                "พัฒนา Health Check Endpoint และ Logging Policy",
                null,
                prevMonthStart.AddDays(14), 1.75m, now.AddDays(-16)),

            MakeTask(
                pOld, cAnalysis,
                "สรุปเอกสารส่งมอบระบบส่งอีเมลรุ่นเก่า",
                "รวบรวมคู่มือการดูแลระบบและรายการปัญหาที่ปิดแล้วให้ฝ่ายสนับสนุน",
                prevMonthStart.AddDays(18), 2.50m, now.AddDays(-14)),

            MakeTask(
                pTask, cMeeting,
                "ทบทวนงานที่ค้างจากเดือนก่อนหน้า",
                "ประเมินงานย่อยที่ไม่จำเป็นต้องทำต่อและสรุปสถานะกับผู้จัดการโครงการ",
                prevMonthStart.AddDays(21), 0.00m, null,
                ClosedWithoutWorkReasonCodes.Other,
                "รวมงานย่อยเข้ากับงานพัฒนาหลักใน Sprint ปัจจุบันแล้ว")
        };

        db.Tasks.AddRange(tasks);
        await db.SaveChangesAsync(ct);
    }
}
