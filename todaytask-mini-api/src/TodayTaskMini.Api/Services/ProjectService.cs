using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Data;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Services;

public sealed partial class ProjectService(
    AppDbContext db,
    IDateTimeProvider clock,
    ICurrentUserService currentUser) : IProjectService
{

    [GeneratedRegex(@"^[A-Z0-9-]{1,20}$")]
    private static partial Regex ProjectCodeRegex();

    [GeneratedRegex(@"^#[0-9A-F]{6}$")]
    private static partial Regex HexColorRegex();

    public async Task<IReadOnlyList<ProjectDto>> GetAllAsync(string? status, CancellationToken ct = default)
    {
        var query = db.Projects.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(status))
        {
            var normalizedStatus = status.Trim().ToLowerInvariant();
            query = query.Where(p => p.Status == normalizedStatus);
        }

        var projects = await query
            .OrderByDescending(p => p.Status == ProjectStatuses.Active)
            .ThenBy(p => p.Code)
            .ToListAsync(ct);

        var stats = await GetProjectStatsAsync(ct);

        return projects.Select(p =>
        {
            var (count, hours) = stats.GetValueOrDefault(p.Id);
            return new ProjectDto(
                p.Id,
                p.Code,
                p.Name,
                p.Color,
                p.Status,
                count,
                hours,
                p.CreatedAt,
                p.UpdatedAt);
        }).ToList();
    }

    public async Task<ProjectDto> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var project = await db.Projects
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new NotFoundProblemException("ไม่พบโครงการที่ระบุ");

        var count = await GetScopedProjectTasksQuery(id).CountAsync(ct);
        var totalHours = await SumProjectHoursAsync(id, ct);

        return new ProjectDto(
            project.Id,
            project.Code,
            project.Name,
            project.Color,
            project.Status,
            count,
            totalHours,
            project.CreatedAt,
            project.UpdatedAt);
    }

    public async Task<ProjectDto> CreateAsync(CreateProjectRequest request, CancellationToken ct = default)
    {
        var (code, name, color, status) = ValidateAndNormalize(
            request.Code,
            request.Name,
            request.Color,
            request.Status);

        var normalizedLower = code.ToLowerInvariant();
        var duplicate = await db.Projects
            .AnyAsync(p => p.Code.ToLower() == normalizedLower, ct);

        if (duplicate)
        {
            throw new ConflictProblemException("code", "รหัสโครงการนี้ถูกใช้งานแล้ว");
        }

        var now = clock.UtcNow;
        var actor = currentUser.Username;
        var project = new Project
        {
            Id = Guid.CreateVersion7(),
            Code = code,
            Name = name,
            Color = color,
            Status = status,
            CreatedAt = now,
            CreatedBy = actor,
            UpdatedAt = now,
            UpdatedBy = actor
        };

        db.Projects.Add(project);
        await db.SaveChangesAsync(ct);

        return new ProjectDto(
            project.Id,
            project.Code,
            project.Name,
            project.Color,
            project.Status,
            0,
            0m,
            project.CreatedAt,
            project.UpdatedAt);
    }

    public async Task<ProjectDto> UpdateAsync(Guid id, UpdateProjectRequest request, CancellationToken ct = default)
    {
        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new NotFoundProblemException("ไม่พบโครงการที่ระบุ");

        var (code, name, color, status) = ValidateAndNormalize(
            request.Code,
            request.Name,
            request.Color,
            request.Status);

        var normalizedLower = code.ToLowerInvariant();
        var duplicate = await db.Projects
            .AnyAsync(p => p.Id != id && p.Code.ToLower() == normalizedLower, ct);

        if (duplicate)
        {
            throw new ConflictProblemException("code", "รหัสโครงการนี้ถูกใช้งานแล้ว");
        }

        project.Code = code;
        project.Name = name;
        project.Color = color;
        project.Status = status;
        project.UpdatedAt = clock.UtcNow;
        project.UpdatedBy = currentUser.Username;

        await db.SaveChangesAsync(ct);

        var count = await GetScopedProjectTasksQuery(id).CountAsync(ct);
        var totalHours = await SumProjectHoursAsync(id, ct);

        return new ProjectDto(
            project.Id,
            project.Code,
            project.Name,
            project.Color,
            project.Status,
            count,
            totalHours,
            project.CreatedAt,
            project.UpdatedAt);
    }

    private static (string Code, string Name, string Color, string Status) ValidateAndNormalize(
        string? rawCode,
        string? rawName,
        string? rawColor,
        string? rawStatus)
    {
        var errors = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase);

        var code = (rawCode ?? string.Empty).Trim().ToUpperInvariant();
        if (string.IsNullOrEmpty(code) || !ProjectCodeRegex().IsMatch(code))
        {
            errors["code"] = ["รหัสโครงการต้องเป็น A-Z, 0-9 หรือ - ความยาว 1-20 ตัวอักษร"];
        }

        var name = (rawName ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(name))
        {
            errors["name"] = ["กรุณาระบุชื่อโครงการ"];
        }
        else if (name.Length > 120)
        {
            errors["name"] = ["ชื่อโครงการยาวเกิน 120 ตัวอักษร"];
        }

        var color = string.IsNullOrWhiteSpace(rawColor)
            ? "#28376E"
            : rawColor.Trim().ToUpperInvariant();
        if (!HexColorRegex().IsMatch(color))
        {
            errors["color"] = ["รูปแบบสีต้องเป็น #RRGGBB"];
        }

        var status = string.IsNullOrWhiteSpace(rawStatus)
            ? ProjectStatuses.Active
            : rawStatus.Trim().ToLowerInvariant();
        if (!ProjectStatuses.All.Contains(status))
        {
            errors["status"] = ["สถานะโครงการต้องเป็น active, on_hold หรือ completed"];
        }

        if (errors.Count > 0)
        {
            throw new ValidationProblemException("ข้อมูลโครงการไม่ถูกต้อง", errors);
        }

        return (code, name, color, status);
    }

    private IQueryable<TaskItem> GetScopedProjectTasksQuery(Guid? projectId = null)
    {
        var query = db.Tasks.AsNoTracking();

        if (!currentUser.IsAdmin)
        {
            var userId = currentUser.UserId;
            query = query.Where(t => t.UserId == userId);
        }

        if (projectId.HasValue)
        {
            query = query.Where(t => t.ProjectId == projectId.Value);
        }

        return query;
    }

    private async Task<Dictionary<Guid, (int Count, decimal Hours)>> GetProjectStatsAsync(CancellationToken ct)
    {
        var activeTasks = GetScopedProjectTasksQuery();

        if (db.Database.IsSqlServer())
        {
            var rows = await activeTasks
                .GroupBy(t => t.ProjectId)
                .Select(g => new
                {
                    ProjectId = g.Key,
                    Count = g.Count(),
                    Hours = g.Sum(t => t.Duration)
                })
                .ToListAsync(ct);

            return rows.ToDictionary(r => r.ProjectId, r => (r.Count, r.Hours));
        }

        var sqliteRows = await activeTasks
            .GroupBy(t => t.ProjectId)
            .Select(g => new
            {
                ProjectId = g.Key,
                Count = g.Count(),
                Hours = g.Sum(t => (double)t.Duration)
            })
            .ToListAsync(ct);

        return sqliteRows.ToDictionary(r => r.ProjectId, r => (r.Count, Math.Round((decimal)r.Hours, 2)));
    }

    private async Task<decimal> SumProjectHoursAsync(Guid projectId, CancellationToken ct)
    {
        var query = GetScopedProjectTasksQuery(projectId);

        if (db.Database.IsSqlServer())
        {
            return await query.SumAsync(t => (decimal?)t.Duration, ct) ?? 0m;
        }

        var doubleSum = await query.SumAsync(t => (double?)t.Duration, ct) ?? 0d;
        return Math.Round((decimal)doubleSum, 2);
    }
}
