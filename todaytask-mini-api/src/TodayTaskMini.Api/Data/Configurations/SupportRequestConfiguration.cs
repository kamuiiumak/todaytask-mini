using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Data.Configurations;

public sealed class SupportRequestConfiguration(bool isSqlServer)
    : IEntityTypeConfiguration<SupportRequest>
{
    public void Configure(EntityTypeBuilder<SupportRequest> builder)
    {
        builder.ToTable("support_requests", table =>
        {
            if (isSqlServer)
            {
                table.HasCheckConstraint(
                    "CK_support_requests_type",
                    "[request_type] IN ('forgot_password', 'account_issue', 'other')");
                table.HasCheckConstraint(
                    "CK_support_requests_status",
                    "[status] IN ('pending', 'resolved')");
            }
        });

        builder.HasKey(r => r.Id);

        builder.Property(r => r.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(r => r.UserId)
            .HasColumnName("user_id");

        builder.Property(r => r.Username)
            .HasColumnName("username")
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(r => r.RequestType)
            .HasColumnName("request_type")
            .HasMaxLength(30)
            .IsUnicode(false)
            .HasDefaultValue(SupportRequestTypes.ForgotPassword)
            .IsRequired();

        builder.Property(r => r.ContactInfo)
            .HasColumnName("contact_info")
            .HasMaxLength(120);

        builder.Property(r => r.Message)
            .HasColumnName("message")
            .HasMaxLength(500);

        builder.Property(r => r.RequestedPasswordHash)
            .HasColumnName("requested_password_hash")
            .HasMaxLength(255);

        builder.Property(r => r.Status)
            .HasColumnName("status")
            .HasMaxLength(20)
            .IsUnicode(false)
            .HasDefaultValue(SupportRequestStatuses.Pending)
            .IsRequired();

        builder.Property(r => r.ResolutionNote)
            .HasColumnName("resolution_note")
            .HasMaxLength(255);

        builder.Property(r => r.ResolvedBy)
            .HasColumnName("resolved_by")
            .HasMaxLength(50);

        var resolvedAt = builder.Property(r => r.ResolvedAt)
            .HasColumnName("resolved_at");

        var createdAt = builder.Property(r => r.CreatedAt)
            .HasColumnName("created_at")
            .IsRequired();

        var updatedAt = builder.Property(r => r.UpdatedAt)
            .HasColumnName("updated_at")
            .IsRequired();

        if (isSqlServer)
        {
            resolvedAt.HasColumnType("datetimeoffset(7)");
            createdAt.HasColumnType("datetimeoffset(7)").HasDefaultValueSql("SYSDATETIMEOFFSET()");
            updatedAt.HasColumnType("datetimeoffset(7)").HasDefaultValueSql("SYSDATETIMEOFFSET()");
        }

        builder.HasOne(r => r.User)
            .WithMany()
            .HasForeignKey(r => r.UserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.NoAction)
            .HasConstraintName("FK_support_requests_users_user_id");

        builder.HasIndex(r => new { r.Status, r.CreatedAt })
            .HasDatabaseName("IX_support_requests_status_created_at");

        builder.HasIndex(r => r.UserId)
            .HasDatabaseName("IX_support_requests_user_id");
    }
}
