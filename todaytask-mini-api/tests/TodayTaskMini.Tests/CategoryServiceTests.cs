using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Services;
using TodayTaskMini.Tests.Helpers;

namespace TodayTaskMini.Tests;

public sealed class CategoryServiceTests
{
    [Fact]
    public async Task CreateAsync_RejectsDuplicateThaiOrEnglishNames_C1()
    {
        using var scope = new TestDbScope();
        await scope.SeedBasicMastersAsync();
        var service = new CategoryService(scope.Db, scope.Clock, scope.UserOptions);

        var exTh = await Assert.ThrowsAsync<ConflictProblemException>(() => service.CreateAsync(
            new CreateCategoryRequest { NameTh = "พัฒนาระบบ", NameEn = "New English Name" }));
        Assert.NotNull(exTh.Errors);
        Assert.True(exTh.Errors!.ContainsKey("nameTh"));

        var exEn = await Assert.ThrowsAsync<ConflictProblemException>(() => service.CreateAsync(
            new CreateCategoryRequest { NameTh = "ชื่อภาษาไทยใหม่", NameEn = "development" }));
        Assert.NotNull(exEn.Errors);
        Assert.True(exEn.Errors!.ContainsKey("nameEn"));
    }

    [Fact]
    public async Task DeleteAsync_BlocksWhenTasksExistAndAllowsWhenZeroTasks_C2_AndFiltersActiveOnly_C3()
    {
        using var scope = new TestDbScope();
        var (activeProject, _, activeCategory, _) = await scope.SeedBasicMastersAsync();
        var categoryService = new CategoryService(scope.Db, scope.Clock, scope.UserOptions);
        var taskService = new TaskService(scope.Db, scope.Clock, scope.RulesOptions, scope.UserOptions);

        // Create unused category -> delete succeeds
        var unused = await categoryService.CreateAsync(new CreateCategoryRequest
        {
            NameTh = "เอกสารทั่วไป",
            NameEn = "General Docs",
            IsActive = true
        });
        await categoryService.DeleteAsync(unused.Id);

        // Attach a task to activeCategory -> delete returns 409 Conflict
        await taskService.CreateAsync(new CreateTaskRequest
        {
            Title = "Task using category",
            ProjectId = activeProject.Id,
            CategoryId = activeCategory.Id,
            TaskDate = scope.Clock.BangkokToday,
            Duration = 1m
        });

        await Assert.ThrowsAsync<ConflictProblemException>(() =>
            categoryService.DeleteAsync(activeCategory.Id));

        // C3: activeOnly excludes inactive categories
        var activeOnly = await categoryService.GetAllAsync(activeOnly: true);
        Assert.All(activeOnly, c => Assert.True(c.IsActive));
    }
}
