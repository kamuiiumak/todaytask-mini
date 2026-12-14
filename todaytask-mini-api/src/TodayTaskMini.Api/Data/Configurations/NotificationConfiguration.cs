using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Data.Configurations;

public sealed class NotificationConfiguration(bool isSqlServer)
    : IEntityTypeConfiguration<Notification>
{
    public void Configure(EntityTypeBuilder<Notification> builder)
    {
        builder.ToTable("notifications", table =>
        {
            if (isSqlServer)
            {
                table.HasCheckConstraint(
                    "CK_notifications_type",
                    "[type] IN ('support_request_created', 'support_request_resolved', 'user_registered', 'task_pending_reminder', 'password_reset', 'system')");

                table.HasCheckConstraint(
                    "CK_notifications_read_consistency",
                    "([is_read] = 0 AND [read_at] IS NULL) OR ([is_read] = 1 AND [read_at] IS NOT NULL)");
            }
        });

        builder.HasKey(n => n.Id);

        builder.Property(n => n.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(n => n.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.Property(n => n.Type)
            .HasColumnName("type")
            .HasMaxLength(40)
            .IsUnicode(false)
            .HasDefaultValue(NotificationTypes.System)
            .IsRequired();

        builder.Property(n => n.Title)
            .HasColumnName("title")
            .HasMaxLength(150)
            .IsRequired();

        builder.Property(n => n.Message)
            .HasColumnName("message")
            .HasMaxLength(500)
            .IsRequired();

        builder.Property(n => n.LinkUrl)
            .HasColumnName("link_url")
            .HasMaxLength(255);

        builder.Property(n => n.ReferenceId)
            .HasColumnName("reference_id");

        builder.Property(n => n.IsRead)
            .HasColumnName("is_read")
            .HasDefaultValue(false)
            .IsRequired();

        var readAt = builder.Property(n => n.ReadAt)
            .HasColumnName("read_at");

        var createdAt = builder.Property(n => n.CreatedAt)
            .HasColumnName("created_at")
            .IsRequired();

        if (isSqlServer)
        {
            readAt.HasColumnType("datetimeoffset(7)");
            createdAt.HasColumnType("datetimeoffset(7)").HasDefaultValueSql("SYSDATETIMEOFFSET()");
        }

        builder.HasOne(n => n.User)
            .WithMany()
            .HasForeignKey(n => n.UserId)
            .HasConstraintName("FK_notifications_users_user_id")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(n => new { n.UserId, n.IsRead, n.CreatedAt })
            .HasDatabaseName("IX_notifications_user_id_is_read_created_at");
    }
}
