using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Data;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;
using TodayTaskMini.Api.Options;

namespace TodayTaskMini.Api.Services;

public sealed class TaskService(
    AppDbContext db,
    IDateTimeProvider clock,
    IOptions<TaskRulesOptions> rulesOptions,
    ICurrentUserService currentUser) : ITaskService
{
    private readonly TaskRulesOptions _rules = rulesOptions.Value;

    public async Task<DailyTasksDto> GetDailyAsync(DateOnly? date, CancellationToken ct = default)
    {
        var today = clock.BangkokToday;
        var targetDate = date ?? today;

        var userId = currentUser.UserId;
        var query = db.Tasks
            .AsNoTracking()
            .Include(t => t.Project)
            .Include(t => t.Category)
            .Where(t => t.UserId == userId && t.TaskDate == targetDate);

        var items = db.Database.IsSqlServer()
            ? await query.OrderBy(t => t.CreatedAt).ToListAsync(ct)
            : (await query.ToListAsync(ct)).OrderBy(t => t.CreatedAt).ToList();

        var dtos = items.Select(t => MapToDto(t, today)).ToList();
        var totalHours = dtos.Sum(d => d.Duration);
        var completedCount = dtos.Count(d =>
            d.Status is TaskStatuses.Completed or TaskStatuses.ClosedWithoutWork);

        return new DailyTasksDto(
            targetDate,
            dtos,
            totalHours,
            completedCount,
            dtos.Count);
    }

    public async Task<PagedResult<TaskDto>> GetPagedAsync(TaskQueryParams query, CancellationToken ct = default)
    {
        var today = clock.BangkokToday;
        var page = Math.Max(1, query.Page);
        var pageSize = Math.Clamp(query.PageSize, 1, 100);

        var filtered = BuildFilteredQuery(query.Month, query.ProjectId, query.Q);
        filtered = TaskStatusCalculator.ApplyStatusFilter(filtered, query.Status, today);

        var totalItems = await filtered.CountAsync(ct);
        var totalHours = await SumDurationAsync(filtered, ct);

        var sorted = ApplySorting(filtered, query.Sort, query.Order);
        var pagedEntities = await sorted
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var items = pagedEntities.Select(t => MapToDto(t, today)).ToList();

        return new PagedResult<TaskDto>(items, page, pageSize, totalItems, totalHours);
    }

    public async Task<TaskSummaryDto> GetSummaryAsync(
        string? month,
        Guid? projectId,
        string? q,
        CancellationToken ct = default)
    {
        var today = clock.BangkokToday;
        var baseQuery = BuildFilteredQuery(month, projectId, q);

        var closedWithoutWork = await baseQuery.CountAsync(
            t => t.ClosedWithoutWorkReasonCode != null, ct);

        var completed = await baseQuery.CountAsync(
            t => t.ClosedWithoutWorkReasonCode == null && t.CompletedAt != null, ct);

        var pending = await baseQuery.CountAsync(
            t => t.ClosedWithoutWorkReasonCode == null && t.CompletedAt == null && t.TaskDate < today, ct);

        var active = await baseQuery.CountAsync(
            t => t.ClosedWithoutWorkReasonCode == null && t.CompletedAt == null && t.TaskDate >= today, ct);

        var total = active + completed + pending + closedWithoutWork;

        return new TaskSummaryDto(active, completed, pending, closedWithoutWork, total);
    }

    public async Task<TaskDto> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var today = clock.BangkokToday;
        var userId = currentUser.UserId;
        var task = await db.Tasks
            .AsNoTracking()
            .Include(t => t.Project)
            .Include(t => t.Category)
            .FirstOrDefaultAsync(t => t.Id == id && t.UserId == userId, ct)
            ?? throw new NotFoundProblemException("ไม่พบงานที่ระบุ หรือถูกลบแล้ว");

        return MapToDto(task, today);
    }

    public async Task<TaskDto> CreateAsync(CreateTaskRequest request, CancellationToken ct = default)
    {
        var today = clock.BangkokToday;
        var (title, description, project, category) = await ValidateTaskWriteAsync(
            request.Title,
            request.Description,
            request.ProjectId,
            request.CategoryId,
            request.TaskDate,
            request.Duration,
            excludeTaskId: null,
            today,
            ct);

        var now = clock.UtcNow;
        var userId = currentUser.UserId;
        var actor = currentUser.Username;
        var task = new TaskItem
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            ProjectId = project.Id,
            CategoryId = category.Id,
            Title = title,
            Description = description,
            TaskDate = request.TaskDate,
            Duration = request.Duration,
            CreatedAt = now,
            CreatedBy = actor,
            UpdatedAt = now,
            UpdatedBy = actor,
            Project = project,
            Category = category
        };

        db.Tasks.Add(task);
        await db.SaveChangesAsync(ct);

        return MapToDto(task, today);
    }

    public async Task<TaskDto> UpdateAsync(Guid id, UpdateTaskRequest request, CancellationToken ct = default)
    {
        var today = clock.BangkokToday;
        var userId = currentUser.UserId;
        var task = await db.Tasks
            .Include(t => t.Project)
            .Include(t => t.Category)
            .FirstOrDefaultAsync(t => t.Id == id && t.UserId == userId, ct)
            ?? throw new NotFoundProblemException("ไม่พบงานที่ระบุ หรือถูกลบแล้ว");

        // Rule R9: Completed or closed_without_work tasks cannot be edited.
        var currentStatus = TaskStatusCalculator.Compute(task, today);
        if (currentStatus is TaskStatuses.Completed or TaskStatuses.ClosedWithoutWork)
        {
            throw new ConflictProblemException("งานนี้ปิดแล้ว ไม่สามารถแก้ไขได้");
        }

        var (title, description, project, category) = await ValidateTaskWriteAsync(
            request.Title,
            request.Description,
            request.ProjectId,
            request.CategoryId,
            request.TaskDate,
            request.Duration,
            excludeTaskId: id,
            today,
            ct);

        task.Title = title;
        task.Description = description;
        task.ProjectId = project.Id;
        task.CategoryId = category.Id;
        task.Project = project;
        task.Category = category;
        task.TaskDate = request.TaskDate;
        task.Duration = request.Duration;
        task.UpdatedAt = clock.UtcNow;
        task.UpdatedBy = currentUser.Username;

        await db.SaveChangesAsync(ct);

        return MapToDto(task, today);
    }

    public async Task<TaskDto> CompleteAsync(Guid id, CompleteTaskRequest request, CancellationToken ct = default)
    {
        var today = clock.BangkokToday;
        var userId = currentUser.UserId;
        var task = await db.Tasks
            .Include(t => t.Project)
            .Include(t => t.Category)
            .FirstOrDefaultAsync(t => t.Id == id && t.UserId == userId, ct)
            ?? throw new NotFoundProblemException("ไม่พบงานที่ระบุ หรือถูกลบแล้ว");

        var currentStatus = TaskStatusCalculator.Compute(task, today);
        if (currentStatus is TaskStatuses.Completed or TaskStatuses.ClosedWithoutWork)
        {
            throw new ConflictProblemException("งานนี้ปิดแล้ว ไม่สามารถดำเนินการซ้ำได้");
        }

        var now = clock.UtcNow;

        if (request.Duration < 0m)
        {
            throw new ValidationProblemException("duration", "เวลาทำงานต้องไม่ติดลบ");
        }

        // Bonus #46: Allow closing with 0 hours ONLY when a valid reasonCode is provided.
        if (request.Duration == 0m)
        {
            var errors = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase);
            var reasonCode = string.IsNullOrWhiteSpace(request.ReasonCode)
                ? null
                : request.ReasonCode.Trim().ToLowerInvariant();

            if (reasonCode is null || !ClosedWithoutWorkReasonCodes.All.Contains(reasonCode))
            {
                errors["reasonCode"] = ["กรุณาเลือกเหตุผลเมื่อปิดงานด้วย 0 ชั่วโมง"];
            }

            var reasonNote = string.IsNullOrWhiteSpace(request.ReasonNote)
                ? null
                : request.ReasonNote.Trim();

            if (reasonCode == ClosedWithoutWorkReasonCodes.Other && string.IsNullOrEmpty(reasonNote))
            {
                errors["reasonNote"] = ["กรุณาระบุรายละเอียดเพิ่มเติมเมื่อเลือกเหตุผล 'อื่นๆ'"];
            }
            else if (reasonNote is not null && reasonNote.Length > 500)
            {
                errors["reasonNote"] = ["หมายเหตุต้องยาวไม่เกิน 500 ตัวอักษร"];
            }

            if (errors.Count > 0)
            {
                throw new ValidationProblemException("ข้อมูลการปิดงานไม่ถูกต้อง", errors);
            }

            task.Duration = 0m;
            task.CompletedAt = null;
            task.ClosedWithoutWorkReasonCode = reasonCode;
            task.ClosedWithoutWorkNote = reasonNote;
            task.UpdatedAt = now;
            task.UpdatedBy = currentUser.Username;

            await db.SaveChangesAsync(ct);
            return MapToDto(task, today);
        }

        // Standard completion (> 0 hours): validate R5 step and R8 daily 14h hard cap excluding own previous hours.
        var durationError = ValidatePositiveDuration(request.Duration);
        if (durationError is not null)
        {
            throw new ValidationProblemException("duration", durationError);
        }

        await EnsureWithinDailyHardLimitAsync(task.TaskDate, request.Duration, excludeTaskId: id, ct);

        task.Duration = request.Duration;
        task.CompletedAt = now;
        task.ClosedWithoutWorkReasonCode = null;
        task.ClosedWithoutWorkNote = null;
        task.UpdatedAt = now;
        task.UpdatedBy = currentUser.Username;

        await db.SaveChangesAsync(ct);
        return MapToDto(task, today);
    }

    public async Task SoftDeleteAsync(Guid id, DeleteTaskRequest request, CancellationToken ct = default)
    {
        var userId = currentUser.UserId;
        var task = await db.Tasks
            .FirstOrDefaultAsync(t => t.Id == id && t.UserId == userId, ct)
            ?? throw new NotFoundProblemException("ไม่พบงานที่ระบุ หรือถูกลบแล้ว");

        // Rule R10: Soft delete requires reason >= 10 characters.
        var reason = (request.Reason ?? string.Empty).Trim();
        if (reason.Length < _rules.MinDeleteReasonLength)
        {
            throw new ValidationProblemException(
                "reason",
                $"กรุณาระบุเหตุผลการลบอย่างน้อย {_rules.MinDeleteReasonLength} ตัวอักษร");
        }

        if (reason.Length > 500)
        {
            throw new ValidationProblemException("reason", "เหตุผลการลบยาวเกิน 500 ตัวอักษร");
        }

        var now = clock.UtcNow;
        task.DeletedAt = now;
        task.DeleteReason = reason;
        task.UpdatedAt = now;
        task.UpdatedBy = currentUser.Username;

        await db.SaveChangesAsync(ct);
    }

    private async Task<(string Title, string? Description, Project Project, Category Category)> ValidateTaskWriteAsync(
        string? rawTitle,
        string? rawDescription,
        Guid projectId,
        Guid categoryId,
        DateOnly taskDate,
        decimal duration,
        Guid? excludeTaskId,
        DateOnly bangkokToday,
        CancellationToken ct)
    {
        var errors = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase);

        // Rule R1: Title required, max 255.
        var title = (rawTitle ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(title))
        {
            errors["title"] = ["กรุณาระบุชื่องาน"];
        }
        else if (title.Length > 255)
        {
            errors["title"] = ["ชื่องานยาวเกิน 255 ตัวอักษร"];
        }

        // Rule R4: Description optional; if provided (non-whitespace), minimum 15 characters.
        var description = string.IsNullOrWhiteSpace(rawDescription) ? null : rawDescription.Trim();
        if (description is not null)
        {
            if (description.Length < _rules.MinDescriptionLength)
            {
                errors["description"] = [$"คำอธิบายต้องมีอย่างน้อย {_rules.MinDescriptionLength} ตัวอักษร"];
            }
            else if (description.Length > 2000)
            {
                errors["description"] = ["คำอธิบายยาวเกิน 2000 ตัวอักษร"];
            }
        }

        // Rule R5: Duration on create/update must be >= 0; if > 0 must be >= 0.25 step 0.25.
        if (duration < 0m)
        {
            errors["duration"] = ["เวลาทำงานต้องไม่ติดลบ"];
        }
        else if (duration > 0m)
        {
            var durationError = ValidatePositiveDuration(duration);
            if (durationError is not null)
            {
                errors["duration"] = [durationError];
            }
        }

        // Rule R6: Backdate max 5 days.
        var minDate = bangkokToday.AddDays(-_rules.MaxBackdateDays);
        if (taskDate < minDate)
        {
            errors["taskDate"] = [$"ไม่สามารถเพิ่ม/แก้ไขงานย้อนหลังเกิน {_rules.MaxBackdateDays} วันได้"];
        }

        // Rule R2: Project must exist and be active.
        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == projectId, ct);
        if (project is null || project.Status != ProjectStatuses.Active)
        {
            errors["projectId"] = ["กรุณาเลือกโครงการที่เปิดใช้งานอยู่"];
        }

        // Rule R3: Category must exist and be active.
        var category = await db.Categories.FirstOrDefaultAsync(c => c.Id == categoryId, ct);
        if (category is null || !category.IsActive)
        {
            errors["categoryId"] = ["กรุณาเลือกหมวดหมู่ที่เปิดใช้งานอยู่"];
        }

        if (errors.Count > 0)
        {
            throw new ValidationProblemException("ข้อมูลงานไม่ถูกต้อง", errors);
        }

        // Rule R8: Daily hard limit <= 14 hours (excluding own previous duration when updating).
        await EnsureWithinDailyHardLimitAsync(taskDate, duration, excludeTaskId, ct);

        return (title, description, project!, category!);
    }

    private string? ValidatePositiveDuration(decimal duration)
    {
        if (duration < _rules.DurationStep)
        {
            return $"ต้องระบุเวลาอย่างน้อย {_rules.DurationStep:0.##} ชั่วโมงต่องาน";
        }

        if (duration % _rules.DurationStep != 0m)
        {
            return $"กรุณากรอกชั่วโมงเป็นทวีคูณของ {_rules.DurationStep:0.##} ชม.";
        }

        return null;
    }

    private async Task EnsureWithinDailyHardLimitAsync(
        DateOnly taskDate,
        decimal newDuration,
        Guid? excludeTaskId,
        CancellationToken ct)
    {
        var userId = currentUser.UserId;
        var dayQuery = db.Tasks
            .AsNoTracking()
            .Where(t => t.UserId == userId && t.TaskDate == taskDate);

        if (excludeTaskId.HasValue)
        {
            dayQuery = dayQuery.Where(t => t.Id != excludeTaskId.Value);
        }

        var existingHours = await SumDurationAsync(dayQuery, ct);
        var projectedTotal = existingHours + newDuration;

        if (projectedTotal > _rules.HardLimitHoursPerDay)
        {
            throw new ValidationProblemException(
                "duration",
                $"รวมเวลาทำงานรายวัน ({projectedTotal:0.##} ชม.) เกิน {_rules.HardLimitHoursPerDay:0.##} ชั่วโมง ไม่สามารถบันทึกได้");
        }
    }

    private IQueryable<TaskItem> BuildFilteredQuery(string? month, Guid? projectId, string? q)
    {
        var userId = currentUser.UserId;
        var query = db.Tasks
            .AsNoTracking()
            .Include(t => t.Project)
            .Include(t => t.Category)
            .Where(t => t.UserId == userId);

        if (!string.IsNullOrWhiteSpace(month)
            && DateOnly.TryParseExact(
                $"{month.Trim()}-01",
                "yyyy-MM-dd",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var monthStart))
        {
            var monthEnd = monthStart.AddMonths(1).AddDays(-1);
            query = query.Where(t => t.TaskDate >= monthStart && t.TaskDate <= monthEnd);
        }

        if (projectId.HasValue)
        {
            query = query.Where(t => t.ProjectId == projectId.Value);
        }

        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim().ToLower();
            query = query.Where(t =>
                t.Title.ToLower().Contains(term)
                || (t.Description != null && t.Description.ToLower().Contains(term))
                || t.Project.Code.ToLower().Contains(term)
                || t.Project.Name.ToLower().Contains(term));
        }

        return query;
    }

    private IQueryable<TaskItem> ApplySorting(IQueryable<TaskItem> query, string? sort, string? order)
    {
        var isAsc = string.Equals(order, "asc", StringComparison.OrdinalIgnoreCase);
        var isSqlServer = db.Database.IsSqlServer();

        if (string.Equals(sort, "duration", StringComparison.OrdinalIgnoreCase))
        {
            if (isSqlServer)
            {
                return isAsc
                    ? query.OrderBy(t => t.Duration).ThenByDescending(t => t.TaskDate).ThenByDescending(t => t.CreatedAt)
                    : query.OrderByDescending(t => t.Duration).ThenByDescending(t => t.TaskDate).ThenByDescending(t => t.CreatedAt);
            }

            // SQLite cannot ORDER BY decimal or DateTimeOffset natively; use double + time-ordered UUIDv7 Id.
            return isAsc
                ? query.OrderBy(t => (double)t.Duration).ThenByDescending(t => t.TaskDate).ThenByDescending(t => t.Id)
                : query.OrderByDescending(t => (double)t.Duration).ThenByDescending(t => t.TaskDate).ThenByDescending(t => t.Id);
        }

        if (isSqlServer)
        {
            return isAsc
                ? query.OrderBy(t => t.TaskDate).ThenBy(t => t.CreatedAt)
                : query.OrderByDescending(t => t.TaskDate).ThenByDescending(t => t.CreatedAt);
        }

        return isAsc
            ? query.OrderBy(t => t.TaskDate).ThenBy(t => t.Id)
            : query.OrderByDescending(t => t.TaskDate).ThenByDescending(t => t.Id);
    }

    private async Task<decimal> SumDurationAsync(IQueryable<TaskItem> query, CancellationToken ct)
    {
        if (db.Database.IsSqlServer())
        {
            return await query.SumAsync(t => (decimal?)t.Duration, ct) ?? 0m;
        }

        var sum = await query.SumAsync(t => (double?)t.Duration, ct) ?? 0d;
        return Math.Round((decimal)sum, 2);
    }

    private static TaskDto MapToDto(TaskItem task, DateOnly bangkokToday)
        => new(
            task.Id,
            task.Title,
            task.Description,
            task.TaskDate,
            task.Duration,
            TaskStatusCalculator.Compute(task, bangkokToday),
            task.CompletedAt,
            new TaskProjectRefDto(task.Project.Id, task.Project.Code, task.Project.Name, task.Project.Color),
            new TaskCategoryRefDto(task.Category.Id, task.Category.NameTh, task.Category.NameEn));
}
