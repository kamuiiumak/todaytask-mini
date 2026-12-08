using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Data;
using TodayTaskMini.Api.Entities;
using TodayTaskMini.Api.Options;
using MSOptions = Microsoft.Extensions.Options.Options;

namespace TodayTaskMini.Tests.Helpers;

public sealed class FakeDateTimeProvider : IDateTimeProvider
{
    public DateTimeOffset UtcNow { get; set; } = new(2026, 12, 8, 2, 0, 0, TimeSpan.Zero); // 09:00 +07:00
    public DateOnly BangkokToday { get; set; } = new(2026, 12, 8);
}

public sealed class TestDbScope : IDisposable
{
    private readonly SqliteConnection _connection;

    public AppDbContext Db { get; }
    public FakeDateTimeProvider Clock { get; }
    public IOptions<TaskRulesOptions> RulesOptions { get; }
    public IOptions<AppUserOptions> UserOptions { get; }

    public TestDbScope(FakeDateTimeProvider? clock = null)
    {
        Clock = clock ?? new FakeDateTimeProvider();
        RulesOptions = MSOptions.Create(new TaskRulesOptions());
        UserOptions = MSOptions.Create(new AppUserOptions());

        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();

        var dbOptions = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(_connection)
            .Options;

        Db = new AppDbContext(dbOptions);
        Db.Database.EnsureCreated();
    }

    public async Task<(Project ActiveProject, Project CompletedProject, Category ActiveCategory, Category InactiveCategory)>
        SeedBasicMastersAsync()
    {
        var now = Clock.UtcNow;
        var userId = UserOptions.Value.CurrentUserId;

        var activeProject = new Project
        {
            Id = Guid.CreateVersion7(),
            Code = "BT-TASK",
            Name = "TodayTask Mini",
            Color = "#20A481",
            Status = ProjectStatuses.Active,
            CreatedAt = now,
            CreatedBy = userId,
            UpdatedAt = now,
            UpdatedBy = userId
        };

        var completedProject = new Project
        {
            Id = Guid.CreateVersion7(),
            Code = "BT-OLD",
            Name = "Legacy System",
            Color = "#64748B",
            Status = ProjectStatuses.Completed,
            CreatedAt = now,
            CreatedBy = userId,
            UpdatedAt = now,
            UpdatedBy = userId
        };

        var activeCategory = new Category
        {
            Id = Guid.CreateVersion7(),
            NameTh = "พัฒนาระบบ",
            NameEn = "Development",
            IsActive = true,
            CreatedAt = now,
            CreatedBy = userId,
            UpdatedAt = now,
            UpdatedBy = userId
        };

        var inactiveCategory = new Category
        {
            Id = Guid.CreateVersion7(),
            NameTh = "ปิดใช้งาน",
            NameEn = "Disabled",
            IsActive = false,
            CreatedAt = now,
            CreatedBy = userId,
            UpdatedAt = now,
            UpdatedBy = userId
        };

        Db.Projects.AddRange(activeProject, completedProject);
        Db.Categories.AddRange(activeCategory, inactiveCategory);
        await Db.SaveChangesAsync();

        return (activeProject, completedProject, activeCategory, inactiveCategory);
    }

    public void Dispose()
    {
        Db.Dispose();
        _connection.Dispose();
    }
}
