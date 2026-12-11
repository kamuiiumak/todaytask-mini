using Microsoft.EntityFrameworkCore;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Data;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;
using TodayTaskMini.Api.Services;
using TodayTaskMini.Tests.Helpers;

namespace TodayTaskMini.Tests;

public sealed class TaskServiceTests
{
    private static TaskService CreateService(TestDbScope scope)
        => new(scope.Db, scope.Clock, scope.RulesOptions, scope.CurrentUser);

    [Fact]
    public async Task CreateAsync_ValidatesCoreRules_R1ToR6()
    {
        using var scope = new TestDbScope();
        var (activeProject, completedProject, activeCategory, inactiveCategory) =
            await scope.SeedBasicMastersAsync();
        var service = CreateService(scope);
        var today = scope.Clock.BangkokToday;

        // R1: Empty title
        var exTitle = await Assert.ThrowsAsync<ValidationProblemException>(() => service.CreateAsync(
            new CreateTaskRequest
            {
                Title = "   ",
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                TaskDate = today,
                Duration = 1m
            }));
        Assert.True(exTitle.Errors.ContainsKey("title"));

        // R2 & R3: Inactive project and category rejected
        var exRefs = await Assert.ThrowsAsync<ValidationProblemException>(() => service.CreateAsync(
            new CreateTaskRequest
            {
                Title = "Valid Title",
                ProjectId = completedProject.Id,
                CategoryId = inactiveCategory.Id,
                TaskDate = today,
                Duration = 1m
            }));
        Assert.True(exRefs.Errors.ContainsKey("projectId"));
        Assert.True(exRefs.Errors.ContainsKey("categoryId"));

        // R4: Short description < 15 chars rejected
        var exDesc = await Assert.ThrowsAsync<ValidationProblemException>(() => service.CreateAsync(
            new CreateTaskRequest
            {
                Title = "Valid Title",
                Description = "สั้นเกินไป",
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                TaskDate = today,
                Duration = 1m
            }));
        Assert.True(exDesc.Errors.ContainsKey("description"));

        // R5: Non-quarter-hour duration rejected
        var exDur = await Assert.ThrowsAsync<ValidationProblemException>(() => service.CreateAsync(
            new CreateTaskRequest
            {
                Title = "Valid Title",
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                TaskDate = today,
                Duration = 1.1m
            }));
        Assert.True(exDur.Errors.ContainsKey("duration"));

        // R6: Backdating > 5 days rejected
        var exBackdate = await Assert.ThrowsAsync<ValidationProblemException>(() => service.CreateAsync(
            new CreateTaskRequest
            {
                Title = "Valid Title",
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                TaskDate = today.AddDays(-6),
                Duration = 1m
            }));
        Assert.True(exBackdate.Errors.ContainsKey("taskDate"));

        // Valid request with exactly 5 days backdate succeeds with status = "pending"
        var created = await service.CreateAsync(new CreateTaskRequest
        {
            Title = "Valid Backdated Task",
            Description = null,
            ProjectId = activeProject.Id,
            CategoryId = activeCategory.Id,
            TaskDate = today.AddDays(-5),
            Duration = 1.25m
        });
        Assert.Equal(TaskStatuses.Pending, created.Status);
    }

    [Fact]
    public async Task DailyHardLimit14h_BlocksExceedingCreateAndDoesNotDoubleCountOwnHoursOnUpdate()
    {
        using var scope = new TestDbScope();
        var (activeProject, _, activeCategory, _) = await scope.SeedBasicMastersAsync();
        var service = CreateService(scope);
        var today = scope.Clock.BangkokToday;

        // Task A: 8h, Task B: 4h => total 12h
        var taskA = await service.CreateAsync(new CreateTaskRequest
        {
            Title = "Task A 8 hours",
            ProjectId = activeProject.Id,
            CategoryId = activeCategory.Id,
            TaskDate = today,
            Duration = 8m
        });

        await service.CreateAsync(new CreateTaskRequest
        {
            Title = "Task B 4 hours",
            ProjectId = activeProject.Id,
            CategoryId = activeCategory.Id,
            TaskDate = today,
            Duration = 4m
        });

        // Creating Task C = 2.25h => 14.25h > 14h hard cap -> 400
        var exCreate = await Assert.ThrowsAsync<ValidationProblemException>(() => service.CreateAsync(
            new CreateTaskRequest
            {
                Title = "Exceeding Task",
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                TaskDate = today,
                Duration = 2.25m
            }));
        Assert.True(exCreate.Errors.ContainsKey("duration"));

        // Updating Task A from 8h -> 10h makes total = 4 + 10 = 14h (must succeed, not double count 8h!)
        var updatedA = await service.UpdateAsync(taskA.Id, new UpdateTaskRequest
        {
            Title = "Task A updated to 10 hours",
            ProjectId = activeProject.Id,
            CategoryId = activeCategory.Id,
            TaskDate = today,
            Duration = 10m
        });
        Assert.Equal(10m, updatedA.Duration);

        // Updating Task A to 10.25h => 14.25h -> blocked
        var exUpdate = await Assert.ThrowsAsync<ValidationProblemException>(() => service.UpdateAsync(
            taskA.Id,
            new UpdateTaskRequest
            {
                Title = "Task A over limit",
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                TaskDate = today,
                Duration = 10.25m
            }));
        Assert.True(exUpdate.Errors.ContainsKey("duration"));
    }

    [Fact]
    public async Task CompleteAsync_SupportsNormalCompletionAndBonus46ZeroHourClosure_AndBlocksUpdateR9()
    {
        using var scope = new TestDbScope();
        var (activeProject, _, activeCategory, _) = await scope.SeedBasicMastersAsync();
        var service = CreateService(scope);
        var today = scope.Clock.BangkokToday;

        var t1 = await service.CreateAsync(new CreateTaskRequest
        {
            Title = "Task to complete normally",
            ProjectId = activeProject.Id,
            CategoryId = activeCategory.Id,
            TaskDate = today,
            Duration = 0m
        });

        // Completing with 0h without reasonCode fails
        await Assert.ThrowsAsync<ValidationProblemException>(() => service.CompleteAsync(
            t1.Id,
            new CompleteTaskRequest { Duration = 0m }));

        // Normal completion
        var completed = await service.CompleteAsync(t1.Id, new CompleteTaskRequest { Duration = 2.5m });
        Assert.Equal(TaskStatuses.Completed, completed.Status);
        Assert.NotNull(completed.CompletedAt);

        // R9: Cannot edit completed task -> 409
        await Assert.ThrowsAsync<ConflictProblemException>(() => service.UpdateAsync(
            t1.Id,
            new UpdateTaskRequest
            {
                Title = "Edit after complete",
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                TaskDate = today,
                Duration = 3m
            }));

        // Bonus #46: Close with 0h using 'other' requires reasonNote
        var t2 = await service.CreateAsync(new CreateTaskRequest
        {
            Title = "Task to close 0h",
            ProjectId = activeProject.Id,
            CategoryId = activeCategory.Id,
            TaskDate = today,
            Duration = 1m
        });

        await Assert.ThrowsAsync<ValidationProblemException>(() => service.CompleteAsync(
            t2.Id,
            new CompleteTaskRequest { Duration = 0m, ReasonCode = "other" }));

        var closed0h = await service.CompleteAsync(t2.Id, new CompleteTaskRequest
        {
            Duration = 0m,
            ReasonCode = "cancelled_by_manager",
            ReasonNote = "หัวหน้าขอยกเลิก"
        });
        Assert.Equal(TaskStatuses.ClosedWithoutWork, closed0h.Status);
        Assert.Equal(0m, closed0h.Duration);
        Assert.Null(closed0h.CompletedAt);
    }

    [Fact]
    public async Task SoftDeleteAsync_EnforcesR10MinLengthAndR11GlobalExclusion()
    {
        using var scope = new TestDbScope();
        var (activeProject, _, activeCategory, _) = await scope.SeedBasicMastersAsync();
        var service = CreateService(scope);
        var today = scope.Clock.BangkokToday;

        var task = await service.CreateAsync(new CreateTaskRequest
        {
            Title = "Task to soft delete",
            ProjectId = activeProject.Id,
            CategoryId = activeCategory.Id,
            TaskDate = today,
            Duration = 4m
        });

        // R10: < 10 chars rejected
        var exReason = await Assert.ThrowsAsync<ValidationProblemException>(() =>
            service.SoftDeleteAsync(task.Id, new DeleteTaskRequest { Reason = "สั้นไป" }));
        Assert.True(exReason.Errors.ContainsKey("reason"));

        // Valid soft delete
        await service.SoftDeleteAsync(task.Id, new DeleteTaskRequest
        {
            Reason = "บันทึกข้อมูลซ้ำกับงานอีกชิ้นหนึ่ง"
        });

        // R11: Excluded from GetById, Daily, Paged, and Summary
        await Assert.ThrowsAsync<NotFoundProblemException>(() => service.GetByIdAsync(task.Id));

        var daily = await service.GetDailyAsync(today);
        Assert.Empty(daily.Items);
        Assert.Equal(0m, daily.TotalHours);

        var paged = await service.GetPagedAsync(new TaskQueryParams());
        Assert.Equal(0, paged.TotalItems);
        Assert.Equal(0m, paged.TotalHours);

        var summary = await service.GetSummaryAsync(null, null, null);
        Assert.Equal(0, summary.Total);

        // Verify record still exists physically in DB when ignoring query filters
        var deletedEntity = await scope.Db.Tasks.IgnoreQueryFilters().FirstOrDefaultAsync(t => t.Id == task.Id);
        Assert.NotNull(deletedEntity);
        Assert.NotNull(deletedEntity!.DeletedAt);
    }

    [Fact]
    public async Task DbSeeder_SeedsB4DatasetIdempotentlyWithAllStatusesAndPerUserSeparation()
    {
        using var scope = new TestDbScope();

        await DbSeeder.SeedAsync(scope.Db, scope.Clock);
        await DbSeeder.SeedAsync(scope.Db, scope.Clock); // Second run is idempotent

        Assert.Equal(3, await scope.Db.Users.CountAsync());
        Assert.Equal(3, await scope.Db.Projects.CountAsync());
        Assert.Equal(5, await scope.Db.Categories.CountAsync());
        Assert.Equal(24, await scope.Db.Tasks.CountAsync());

        var user01 = await scope.Db.Users.FirstAsync(u => u.Username == "user01");
        var user02 = await scope.Db.Users.FirstAsync(u => u.Username == "user02");
        scope.SwitchUser(user01);

        var taskService = CreateService(scope);
        var summary = await taskService.GetSummaryAsync(null, null, null);
        Assert.Equal(15, summary.Total);
        Assert.True(summary.Active > 0);
        Assert.True(summary.Completed > 0);
        Assert.True(summary.Pending > 0);
        Assert.True(summary.ClosedWithoutWork > 0);

        // Search & Sort by duration ascending
        var sortedAsc = await taskService.GetPagedAsync(new TaskQueryParams
        {
            Sort = "duration",
            Order = "asc",
            PageSize = 5
        });
        Assert.Equal(5, sortedAsc.Items.Count);
        Assert.True(sortedAsc.Items[0].Duration <= sortedAsc.Items[1].Duration);
        Assert.Equal(15, sortedAsc.TotalItems);

        // Search by project code via 'q'
        var filteredByCode = await taskService.GetPagedAsync(new TaskQueryParams { Q = "BT-OLD" });
        Assert.Equal(2, filteredByCode.TotalItems);

        // Switching to user02 shows only user02's isolated 9 tasks
        scope.SwitchUser(user02);
        var user02Summary = await taskService.GetSummaryAsync(null, null, null);
        Assert.Equal(9, user02Summary.Total);

        // Category 'Admin' must have 0 tasks so C2 delete works
        var categoryService = new CategoryService(scope.Db, scope.Clock, scope.CurrentUser);
        var categories = await categoryService.GetAllAsync(null);
        var adminCategory = Assert.Single(categories, c => c.NameEn == "Admin");
        Assert.Equal(0, adminCategory.TaskCount);
    }
}
