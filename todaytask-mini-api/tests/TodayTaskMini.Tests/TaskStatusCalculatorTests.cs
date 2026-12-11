using TodayTaskMini.Api.Entities;
using TodayTaskMini.Api.Services;
using TodayTaskMini.Tests.Helpers;

namespace TodayTaskMini.Tests;

public sealed class TaskStatusCalculatorTests
{
    private static readonly DateOnly Today = new(2026, 12, 8);

    [Fact]
    public void Compute_FollowsStrictFourLevelPriority()
    {
        // Priority 1 wins even if CompletedAt is set and TaskDate < Today
        Assert.Equal(
            TaskStatuses.ClosedWithoutWork,
            TaskStatusCalculator.Compute("cancelled_by_manager", DateTimeOffset.UtcNow, Today.AddDays(-2), Today));

        // Priority 2 beats pending when TaskDate < Today
        Assert.Equal(
            TaskStatuses.Completed,
            TaskStatusCalculator.Compute(null, DateTimeOffset.UtcNow, Today.AddDays(-1), Today));

        // Priority 3: TaskDate < Today without completion
        Assert.Equal(
            TaskStatuses.Pending,
            TaskStatusCalculator.Compute(null, null, Today.AddDays(-1), Today));

        // Priority 4: TaskDate >= Today without completion
        Assert.Equal(
            TaskStatuses.Active,
            TaskStatusCalculator.Compute(null, null, Today, Today));
    }

    [Fact]
    public async Task ApplyStatusFilter_FiltersEachStatusAccuratelyInDatabase()
    {
        using var scope = new TestDbScope();
        var (activeProject, _, activeCategory, _) = await scope.SeedBasicMastersAsync();
        var userId = scope.User01.Id;
        var username = scope.User01.Username;

        scope.Db.Tasks.AddRange(
            new TaskItem
            {
                Id = Guid.CreateVersion7(),
                UserId = userId,
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                Title = "Active today",
                TaskDate = Today,
                Duration = 1m,
                CreatedAt = scope.Clock.UtcNow,
                CreatedBy = username,
                UpdatedAt = scope.Clock.UtcNow,
                UpdatedBy = username
            },
            new TaskItem
            {
                Id = Guid.CreateVersion7(),
                UserId = userId,
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                Title = "Completed yesterday",
                TaskDate = Today.AddDays(-1),
                Duration = 2m,
                CompletedAt = scope.Clock.UtcNow,
                CreatedAt = scope.Clock.UtcNow,
                CreatedBy = username,
                UpdatedAt = scope.Clock.UtcNow,
                UpdatedBy = username
            },
            new TaskItem
            {
                Id = Guid.CreateVersion7(),
                UserId = userId,
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                Title = "Pending yesterday",
                TaskDate = Today.AddDays(-1),
                Duration = 1.5m,
                CreatedAt = scope.Clock.UtcNow,
                CreatedBy = username,
                UpdatedAt = scope.Clock.UtcNow,
                UpdatedBy = username
            },
            new TaskItem
            {
                Id = Guid.CreateVersion7(),
                UserId = userId,
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                Title = "Closed 0h",
                TaskDate = Today.AddDays(-2),
                Duration = 0m,
                ClosedWithoutWorkReasonCode = ClosedWithoutWorkReasonCodes.ForgotToDo,
                CreatedAt = scope.Clock.UtcNow,
                CreatedBy = username,
                UpdatedAt = scope.Clock.UtcNow,
                UpdatedBy = username
            });

        await scope.Db.SaveChangesAsync();

        Assert.Equal("Active today", Assert.Single(TaskStatusCalculator.ApplyStatusFilter(scope.Db.Tasks, TaskStatuses.Active, Today).ToList()).Title);
        Assert.Equal("Completed yesterday", Assert.Single(TaskStatusCalculator.ApplyStatusFilter(scope.Db.Tasks, TaskStatuses.Completed, Today).ToList()).Title);
        Assert.Equal("Pending yesterday", Assert.Single(TaskStatusCalculator.ApplyStatusFilter(scope.Db.Tasks, TaskStatuses.Pending, Today).ToList()).Title);
        Assert.Equal("Closed 0h", Assert.Single(TaskStatusCalculator.ApplyStatusFilter(scope.Db.Tasks, TaskStatuses.ClosedWithoutWork, Today).ToList()).Title);
    }
}
