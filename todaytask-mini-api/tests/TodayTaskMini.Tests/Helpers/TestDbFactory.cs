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

public sealed class FakeCurrentUserService : ICurrentUserService
{
    public User? Current { get; set; }

    public bool IsAuthenticated => Current is not null;

    public Guid UserId
        => Current?.Id ?? throw new UnauthorizedProblemException("กรุณาเข้าสู่ระบบก่อนใช้งาน");

    public string Username => Current?.Username ?? "system";
    public string DisplayName => Current?.DisplayName ?? Username;
    public string Role => Current?.Role ?? UserRoles.User;
    public bool IsAdmin => string.Equals(Role, UserRoles.Admin, StringComparison.OrdinalIgnoreCase);

    public void SetUser(User? user) => Current = user;
}

public sealed class TestDbScope : IDisposable
{
    private readonly SqliteConnection _connection;

    public AppDbContext Db { get; }
    public FakeDateTimeProvider Clock { get; }
    public FakeCurrentUserService CurrentUser { get; }
    public IOptions<TaskRulesOptions> RulesOptions { get; }
    public IOptions<JwtOptions> JwtOptions { get; }
    public IPasswordHashService PasswordHasher { get; } = new Pbkdf2PasswordHashService();
    public RsaEncryptionService RsaEncryption { get; } = new();

    public User AdminUser { get; private set; } = null!;
    public User User01 { get; private set; } = null!;
    public User User02 { get; private set; } = null!;

    public TestDbScope(FakeDateTimeProvider? clock = null)
    {
        Clock = clock ?? new FakeDateTimeProvider();
        CurrentUser = new FakeCurrentUserService();
        RulesOptions = MSOptions.Create(new TaskRulesOptions());
        JwtOptions = MSOptions.Create(new JwtOptions
        {
            Key = "TestJwtSecretKeyThatIsLongEnoughForHmacSha256!",
            Issuer = "TodayTaskMini.Api",
            Audience = "TodayTaskMini.Web",
            ExpiresInMinutes = 60
        });

        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();

        var dbOptions = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(_connection)
            .Options;

        Db = new AppDbContext(dbOptions);
        Db.Database.EnsureCreated();
    }

    public void SwitchUser(User? user) => CurrentUser.SetUser(user);

    public async Task<(Project ActiveProject, Project CompletedProject, Category ActiveCategory, Category InactiveCategory)>
        SeedBasicMastersAsync()
    {
        var now = Clock.UtcNow;

        AdminUser = new User
        {
            Id = Guid.CreateVersion7(),
            Username = "admin",
            PasswordHash = PasswordHasher.HashPassword("Admin@1234"),
            DisplayName = "ผู้ดูแลระบบ",
            Role = UserRoles.Admin,
            IsActive = true,
            CreatedAt = now,
            CreatedBy = "system",
            UpdatedAt = now,
            UpdatedBy = "system"
        };

        User01 = new User
        {
            Id = Guid.CreateVersion7(),
            Username = "user01",
            PasswordHash = PasswordHasher.HashPassword("User@1234"),
            DisplayName = "ธนกร ส.",
            Role = UserRoles.User,
            IsActive = true,
            CreatedAt = now,
            CreatedBy = "admin",
            UpdatedAt = now,
            UpdatedBy = "admin"
        };

        User02 = new User
        {
            Id = Guid.CreateVersion7(),
            Username = "user02",
            PasswordHash = PasswordHasher.HashPassword("User@1234"),
            DisplayName = "นภาพร ม.",
            Role = UserRoles.User,
            IsActive = true,
            CreatedAt = now,
            CreatedBy = "admin",
            UpdatedAt = now,
            UpdatedBy = "admin"
        };

        CurrentUser.SetUser(User01);

        var activeProject = new Project
        {
            Id = Guid.CreateVersion7(),
            Code = "BT-TASK",
            Name = "TodayTask Mini",
            Color = "#20A481",
            Status = ProjectStatuses.Active,
            CreatedAt = now,
            CreatedBy = AdminUser.Username,
            UpdatedAt = now,
            UpdatedBy = AdminUser.Username
        };

        var completedProject = new Project
        {
            Id = Guid.CreateVersion7(),
            Code = "BT-OLD",
            Name = "Legacy System",
            Color = "#64748B",
            Status = ProjectStatuses.Completed,
            CreatedAt = now,
            CreatedBy = AdminUser.Username,
            UpdatedAt = now,
            UpdatedBy = AdminUser.Username
        };

        var activeCategory = new Category
        {
            Id = Guid.CreateVersion7(),
            NameTh = "พัฒนาระบบ",
            NameEn = "Development",
            IsActive = true,
            CreatedAt = now,
            CreatedBy = AdminUser.Username,
            UpdatedAt = now,
            UpdatedBy = AdminUser.Username
        };

        var inactiveCategory = new Category
        {
            Id = Guid.CreateVersion7(),
            NameTh = "ปิดใช้งาน",
            NameEn = "Disabled",
            IsActive = false,
            CreatedAt = now,
            CreatedBy = AdminUser.Username,
            UpdatedAt = now,
            UpdatedBy = AdminUser.Username
        };

        Db.Users.AddRange(AdminUser, User01, User02);
        Db.Projects.AddRange(activeProject, completedProject);
        Db.Categories.AddRange(activeCategory, inactiveCategory);
        await Db.SaveChangesAsync();

        return (activeProject, completedProject, activeCategory, inactiveCategory);
    }

    public void Dispose()
    {
        RsaEncryption.Dispose();
        Db.Dispose();
        _connection.Dispose();
    }
}
