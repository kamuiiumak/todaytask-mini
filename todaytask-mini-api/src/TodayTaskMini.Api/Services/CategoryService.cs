using Microsoft.EntityFrameworkCore;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Data;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Services;

public sealed class CategoryService(
    AppDbContext db,
    IDateTimeProvider clock,
    ICurrentUserService currentUser) : ICategoryService
{

    public async Task<IReadOnlyList<CategoryDto>> GetAllAsync(bool? activeOnly, CancellationToken ct = default)
    {
        var query = db.Categories.AsNoTracking();

        if (activeOnly == true)
        {
            query = query.Where(c => c.IsActive);
        }

        var categories = await query
            .OrderByDescending(c => c.IsActive)
            .ThenBy(c => c.NameTh)
            .ToListAsync(ct);

        var countsQuery = db.Tasks.AsNoTracking();
        if (!currentUser.IsAdmin)
        {
            var userId = currentUser.UserId;
            countsQuery = countsQuery.Where(t => t.UserId == userId);
        }

        var counts = await countsQuery
            .GroupBy(t => t.CategoryId)
            .Select(g => new { CategoryId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.CategoryId, x => x.Count, ct);

        return categories.Select(c => new CategoryDto(
            c.Id,
            c.NameTh,
            c.NameEn,
            c.IsActive,
            counts.GetValueOrDefault(c.Id),
            c.CreatedAt,
            c.UpdatedAt)).ToList();
    }

    public async Task<CategoryDto> CreateAsync(CreateCategoryRequest request, CancellationToken ct = default)
    {
        var (nameTh, nameEn) = ValidateNames(request.NameTh, request.NameEn);
        await EnsureUniqueNamesAsync(nameTh, nameEn, excludeId: null, ct);

        var now = clock.UtcNow;
        var actor = currentUser.Username;
        var category = new Category
        {
            Id = Guid.CreateVersion7(),
            NameTh = nameTh,
            NameEn = nameEn,
            IsActive = request.IsActive,
            CreatedAt = now,
            CreatedBy = actor,
            UpdatedAt = now,
            UpdatedBy = actor
        };

        db.Categories.Add(category);
        await db.SaveChangesAsync(ct);

        return new CategoryDto(
            category.Id,
            category.NameTh,
            category.NameEn,
            category.IsActive,
            0,
            category.CreatedAt,
            category.UpdatedAt);
    }

    public async Task<CategoryDto> UpdateAsync(Guid id, UpdateCategoryRequest request, CancellationToken ct = default)
    {
        var category = await db.Categories.FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new NotFoundProblemException("ไม่พบหมวดหมู่ที่ระบุ");

        var (nameTh, nameEn) = ValidateNames(request.NameTh, request.NameEn);
        await EnsureUniqueNamesAsync(nameTh, nameEn, excludeId: id, ct);

        category.NameTh = nameTh;
        category.NameEn = nameEn;
        category.IsActive = request.IsActive;
        category.UpdatedAt = clock.UtcNow;
        category.UpdatedBy = currentUser.Username;

        await db.SaveChangesAsync(ct);

        var countQuery = db.Tasks.AsNoTracking().Where(t => t.CategoryId == id);
        if (!currentUser.IsAdmin)
        {
            var userId = currentUser.UserId;
            countQuery = countQuery.Where(t => t.UserId == userId);
        }

        var taskCount = await countQuery.CountAsync(ct);

        return new CategoryDto(
            category.Id,
            category.NameTh,
            category.NameEn,
            category.IsActive,
            taskCount,
            category.CreatedAt,
            category.UpdatedAt);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var category = await db.Categories.FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new NotFoundProblemException("ไม่พบหมวดหมู่ที่ระบุ");

        // Rule C2: Category can only be deleted when active task count is 0.
        var activeTaskCount = await db.Tasks.CountAsync(t => t.CategoryId == id, ct);
        if (activeTaskCount > 0)
        {
            throw new ConflictProblemException("หมวดหมู่ที่มีงานใช้อยู่ ห้ามลบ ให้ปิดใช้งานแทน");
        }

        // Guard against FK Restrict errors if only soft-deleted tasks still reference this category.
        var hasAnyHistoricalReference = await db.Tasks
            .IgnoreQueryFilters()
            .AnyAsync(t => t.CategoryId == id, ct);
        if (hasAnyHistoricalReference)
        {
            throw new ConflictProblemException(
                "ไม่สามารถลบหมวดหมู่ได้ เนื่องจากมีประวัติงานที่ถูกลบอ้างอิงอยู่ ให้ปิดใช้งานแทน");
        }

        db.Categories.Remove(category);
        await db.SaveChangesAsync(ct);
    }

    private static (string NameTh, string NameEn) ValidateNames(string? rawTh, string? rawEn)
    {
        var errors = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase);

        var nameTh = (rawTh ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(nameTh))
        {
            errors["nameTh"] = ["กรุณาระบุชื่อหมวดหมู่ภาษาไทย"];
        }
        else if (nameTh.Length > 100)
        {
            errors["nameTh"] = ["ชื่อหมวดหมู่ภาษาไทยยาวเกิน 100 ตัวอักษร"];
        }

        var nameEn = (rawEn ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(nameEn))
        {
            errors["nameEn"] = ["กรุณาระบุชื่อหมวดหมู่ภาษาอังกฤษ"];
        }
        else if (nameEn.Length > 100)
        {
            errors["nameEn"] = ["ชื่อหมวดหมู่ภาษาอังกฤษยาวเกิน 100 ตัวอักษร"];
        }

        if (errors.Count > 0)
        {
            throw new ValidationProblemException("ข้อมูลหมวดหมู่ไม่ถูกต้อง", errors);
        }

        return (nameTh, nameEn);
    }

    private async Task EnsureUniqueNamesAsync(
        string nameTh,
        string nameEn,
        Guid? excludeId,
        CancellationToken ct)
    {
        var thLower = nameTh.ToLowerInvariant();
        var enLower = nameEn.ToLowerInvariant();

        var duplicateTh = await db.Categories.AnyAsync(
            c => (!excludeId.HasValue || c.Id != excludeId.Value) && c.NameTh.ToLower() == thLower,
            ct);

        if (duplicateTh)
        {
            throw new ConflictProblemException("nameTh", "ชื่อหมวดหมู่ภาษาไทยนี้มีอยู่แล้ว");
        }

        var duplicateEn = await db.Categories.AnyAsync(
            c => (!excludeId.HasValue || c.Id != excludeId.Value) && c.NameEn.ToLower() == enLower,
            ct);

        if (duplicateEn)
        {
            throw new ConflictProblemException("nameEn", "ชื่อหมวดหมู่ภาษาอังกฤษนี้มีอยู่แล้ว");
        }
    }
}
