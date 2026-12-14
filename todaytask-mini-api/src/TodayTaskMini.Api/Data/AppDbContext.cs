using Microsoft.EntityFrameworkCore;
using TodayTaskMini.Api.Data.Configurations;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Data;

/// <summary>
/// Application database context enforcing soft-delete query filters on `tasks`.
/// </summary>
public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<TaskItem> Tasks => Set<TaskItem>();
    public DbSet<SupportRequest> SupportRequests => Set<SupportRequest>();
    public DbSet<Notification> Notifications => Set<Notification>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        var isSqlServer = Database.IsSqlServer();

        modelBuilder.ApplyConfiguration(new UserConfiguration(isSqlServer));
        modelBuilder.ApplyConfiguration(new ProjectConfiguration(isSqlServer));
        modelBuilder.ApplyConfiguration(new CategoryConfiguration(isSqlServer));
        modelBuilder.ApplyConfiguration(new TaskItemConfiguration(isSqlServer));
        modelBuilder.ApplyConfiguration(new SupportRequestConfiguration(isSqlServer));
        modelBuilder.ApplyConfiguration(new NotificationConfiguration(isSqlServer));

        // Rule R11: Soft-deleted tasks are excluded from every normal query and hour summation.
        modelBuilder.Entity<TaskItem>().HasQueryFilter(t => t.DeletedAt == null);
    }
}
