using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Data.Configurations;

public sealed class UserConfiguration(bool isSqlServer) : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> builder)
    {
        builder.ToTable("users", table =>
        {
            if (isSqlServer)
            {
                table.HasCheckConstraint(
                    "CK_users_role",
                    "[role] IN ('user', 'admin')");
            }
        });

        builder.HasKey(u => u.Id);

        builder.Property(u => u.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(u => u.Username)
            .HasColumnName("username")
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(u => u.PasswordHash)
            .HasColumnName("password_hash")
            .HasMaxLength(255)
            .IsRequired();

        builder.Property(u => u.DisplayName)
            .HasColumnName("display_name")
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(u => u.Role)
            .HasColumnName("role")
            .HasMaxLength(20)
            .IsUnicode(false)
            .HasDefaultValue(UserRoles.User)
            .IsRequired();

        builder.Property(u => u.IsActive)
            .HasColumnName("is_active")
            .HasDefaultValue(true)
            .IsRequired();

        var createdAt = builder.Property(u => u.CreatedAt)
            .HasColumnName("created_at")
            .IsRequired();

        var updatedAt = builder.Property(u => u.UpdatedAt)
            .HasColumnName("updated_at")
            .IsRequired();

        if (isSqlServer)
        {
            createdAt.HasColumnType("datetimeoffset(7)").HasDefaultValueSql("SYSDATETIMEOFFSET()");
            updatedAt.HasColumnType("datetimeoffset(7)").HasDefaultValueSql("SYSDATETIMEOFFSET()");
        }

        builder.Property(u => u.CreatedBy)
            .HasColumnName("created_by")
            .HasMaxLength(50)
            .HasDefaultValue("system")
            .IsRequired();

        builder.Property(u => u.UpdatedBy)
            .HasColumnName("updated_by")
            .HasMaxLength(50)
            .HasDefaultValue("system")
            .IsRequired();

        builder.HasIndex(u => u.Username)
            .HasDatabaseName("UX_users_username")
            .IsUnique();

        builder.HasIndex(u => new { u.Role, u.IsActive })
            .HasDatabaseName("IX_users_role_active");
    }
}
