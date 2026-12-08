using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;
using TodayTaskMini.Api.Services;
using TodayTaskMini.Tests.Helpers;

namespace TodayTaskMini.Tests;

public sealed class ProjectServiceTests
{
    [Fact]
    public async Task CreateAsync_AutoUppercasesCodeAndRejectsInvalidOrDuplicate_P1_P2()
    {
        using var scope = new TestDbScope();
        await scope.SeedBasicMastersAsync();
        var service = new ProjectService(scope.Db, scope.Clock, scope.UserOptions);

        // P1: lowercase trimmed input -> BT-NEW
        var created = await service.CreateAsync(new CreateProjectRequest
        {
            Code = "  bt-new  ",
            Name = "New Internal Project",
            Color = "#28376e",
            Status = ProjectStatuses.Active
        });
        Assert.Equal("BT-NEW", created.Code);
        Assert.Equal("#28376E", created.Color);

        // P1: duplicate code (case-insensitive) -> 409
        var exDup = await Assert.ThrowsAsync<ConflictProblemException>(() => service.CreateAsync(
            new CreateProjectRequest
            {
                Code = "bt-new",
                Name = "Duplicate Project",
                Color = "#28376E",
                Status = ProjectStatuses.Active
            }));
        Assert.NotNull(exDup.Errors);
        Assert.True(exDup.Errors!.ContainsKey("code"));

        // P1: invalid characters in code & P2 invalid status -> 400
        var exInvalid = await Assert.ThrowsAsync<ValidationProblemException>(() => service.CreateAsync(
            new CreateProjectRequest
            {
                Code = "INVALID CODE!",
                Name = "Bad Project",
                Color = "red",
                Status = "archived"
            }));
        Assert.True(exInvalid.Errors.ContainsKey("code"));
        Assert.True(exInvalid.Errors.ContainsKey("color"));
        Assert.True(exInvalid.Errors.ContainsKey("status"));
    }
}
