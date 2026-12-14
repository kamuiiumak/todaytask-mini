using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Data.Configurations;

public sealed class ProjectConfiguration(bool isSqlServer) : IEntityTypeConfiguration<Project>
{
    public void Configure(EntityTypeBuilder<Project> builder)
    {
        builder.ToTable("projects", table =>
        {
            if (isSqlServer)
            {
                table.HasCheckConstraint(
                    "CK_projects_status",
                    "[status] IN ('active', 'on_hold', 'completed')");
            }
        });

        builder.HasKey(p => p.Id);

        builder.Property(p => p.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(p => p.Code)
            .HasColumnName("code")
            .HasMaxLength(20)
            .IsUnicode(false)
            .IsRequired();

        builder.Property(p => p.Name)
            .HasColumnName("name")
            .HasMaxLength(120)
            .IsRequired();

        builder.Property(p => p.Color)
            .HasColumnName("color")
            .HasMaxLength(7)
            .IsUnicode(false)
            .HasDefaultValue("#28376E")
            .IsRequired();

        builder.Property(p => p.Status)
            .HasColumnName("status")
            .HasMaxLength(20)
            .IsUnicode(false)
            .HasDefaultValue(ProjectStatuses.Active)
            .IsRequired();

        var createdAt = builder.Property(p => p.CreatedAt)
            .HasColumnName("created_at")
            .IsRequired();

        var updatedAt = builder.Property(p => p.UpdatedAt)
            .HasColumnName("updated_at")
            .IsRequired();

        if (isSqlServer)
        {
            createdAt.HasColumnType("datetimeoffset(7)").HasDefaultValueSql("SYSDATETIMEOFFSET()");
            updatedAt.HasColumnType("datetimeoffset(7)").HasDefaultValueSql("SYSDATETIMEOFFSET()");
        }

        builder.Property(p => p.CreatedBy)
            .HasColumnName("created_by")
            .HasMaxLength(50)
            .HasDefaultValue("system")
            .IsRequired();

        builder.Property(p => p.UpdatedBy)
            .HasColumnName("updated_by")
            .HasMaxLength(50)
            .HasDefaultValue("system")
            .IsRequired();

        builder.HasIndex(p => p.Code)
            .HasDatabaseName("UX_projects_code")
            .IsUnique();

        builder.HasIndex(p => p.Status)
            .HasDatabaseName("IX_projects_status");
    }
}
