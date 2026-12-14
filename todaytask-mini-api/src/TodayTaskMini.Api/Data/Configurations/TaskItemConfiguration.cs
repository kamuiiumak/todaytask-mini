using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Data.Configurations;

public sealed class TaskItemConfiguration(bool isSqlServer) : IEntityTypeConfiguration<TaskItem>
{
    public void Configure(EntityTypeBuilder<TaskItem> builder)
    {
        builder.ToTable("tasks", table =>
        {
            if (isSqlServer)
            {
                table.HasCheckConstraint(
                    "CK_tasks_duration_non_negative",
                    "[duration] >= 0");

                table.HasCheckConstraint(
                    "CK_tasks_duration_quarter_step",
                    "[duration] * 4 = FLOOR([duration] * 4)");

                table.HasCheckConstraint(
                    "CK_tasks_closed_reason",
                    "[closed_without_work_reason_code] IS NULL OR [closed_without_work_reason_code] IN ('cancelled_by_manager', 'forgot_to_do', 'insufficient_time', 'other')");

                table.HasCheckConstraint(
                    "CK_tasks_soft_delete_consistency",
                    "([deleted_at] IS NULL AND [delete_reason] IS NULL) OR ([deleted_at] IS NOT NULL AND LEN(LTRIM(RTRIM([delete_reason]))) >= 10)");
            }
        });

        builder.HasKey(t => t.Id);

        builder.Property(t => t.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(t => t.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.Property(t => t.ProjectId)
            .HasColumnName("project_id")
            .IsRequired();

        builder.Property(t => t.CategoryId)
            .HasColumnName("category_id")
            .IsRequired();

        builder.Property(t => t.Title)
            .HasColumnName("title")
            .HasMaxLength(255)
            .IsRequired();

        builder.Property(t => t.Description)
            .HasColumnName("description")
            .HasMaxLength(2000);

        var taskDate = builder.Property(t => t.TaskDate)
            .HasColumnName("task_date")
            .IsRequired();

        var duration = builder.Property(t => t.Duration)
            .HasColumnName("duration")
            .HasPrecision(5, 2)
            .HasDefaultValue(0m)
            .IsRequired();

        var completedAt = builder.Property(t => t.CompletedAt)
            .HasColumnName("completed_at");

        builder.Property(t => t.ClosedWithoutWorkReasonCode)
            .HasColumnName("closed_without_work_reason_code")
            .HasMaxLength(30)
            .IsUnicode(false);

        builder.Property(t => t.ClosedWithoutWorkNote)
            .HasColumnName("closed_without_work_note")
            .HasMaxLength(500);

        var deletedAt = builder.Property(t => t.DeletedAt)
            .HasColumnName("deleted_at");

        builder.Property(t => t.DeleteReason)
            .HasColumnName("delete_reason")
            .HasMaxLength(500);

        var createdAt = builder.Property(t => t.CreatedAt)
            .HasColumnName("created_at")
            .IsRequired();

        var updatedAt = builder.Property(t => t.UpdatedAt)
            .HasColumnName("updated_at")
            .IsRequired();

        if (isSqlServer)
        {
            taskDate.HasColumnType("date");
            duration.HasColumnType("decimal(5,2)");
            completedAt.HasColumnType("datetimeoffset(7)");
            deletedAt.HasColumnType("datetimeoffset(7)");
            createdAt.HasColumnType("datetimeoffset(7)").HasDefaultValueSql("SYSDATETIMEOFFSET()");
            updatedAt.HasColumnType("datetimeoffset(7)").HasDefaultValueSql("SYSDATETIMEOFFSET()");
        }

        builder.Property(t => t.CreatedBy)
            .HasColumnName("created_by")
            .HasMaxLength(50)
            .HasDefaultValue("system")
            .IsRequired();

        builder.Property(t => t.UpdatedBy)
            .HasColumnName("updated_by")
            .HasMaxLength(50)
            .HasDefaultValue("system")
            .IsRequired();

        builder.HasOne(t => t.User)
            .WithMany(u => u.Tasks)
            .HasForeignKey(t => t.UserId)
            .HasConstraintName("FK_tasks_users_user_id")
            .OnDelete(DeleteBehavior.Restrict);

        // Restrict delete on master tables to enforce P3 & C2 integrity.
        builder.HasOne(t => t.Project)
            .WithMany(p => p.Tasks)
            .HasForeignKey(t => t.ProjectId)
            .HasConstraintName("FK_tasks_projects_project_id")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(t => t.Category)
            .WithMany(c => c.Tasks)
            .HasForeignKey(t => t.CategoryId)
            .HasConstraintName("FK_tasks_categories_category_id")
            .OnDelete(DeleteBehavior.Restrict);

        if (isSqlServer)
        {
            builder.HasIndex(t => new { t.UserId, t.TaskDate })
                .HasDatabaseName("IX_tasks_user_id_task_date_active")
                .HasFilter("[deleted_at] IS NULL")
                .IncludeProperties(t => new
                {
                    t.Duration,
                    t.CompletedAt,
                    t.ClosedWithoutWorkReasonCode,
                    t.ProjectId,
                    t.CategoryId
                });

            builder.HasIndex(t => t.ProjectId)
                .HasDatabaseName("IX_tasks_project_id")
                .HasFilter("[deleted_at] IS NULL");

            builder.HasIndex(t => t.CategoryId)
                .HasDatabaseName("IX_tasks_category_id")
                .HasFilter("[deleted_at] IS NULL");

            builder.HasIndex(t => t.DeletedAt)
                .HasDatabaseName("IX_tasks_deleted_at")
                .HasFilter("[deleted_at] IS NOT NULL");
        }
        else
        {
            builder.HasIndex(t => new { t.UserId, t.TaskDate }).HasDatabaseName("IX_tasks_user_id_task_date_active");
            builder.HasIndex(t => t.ProjectId).HasDatabaseName("IX_tasks_project_id");
            builder.HasIndex(t => t.CategoryId).HasDatabaseName("IX_tasks_category_id");
            builder.HasIndex(t => t.DeletedAt).HasDatabaseName("IX_tasks_deleted_at");
        }
    }
}
