using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Data.Configurations;

public sealed class CategoryConfiguration(bool isSqlServer) : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> builder)
    {
        builder.ToTable("categories");

        builder.HasKey(c => c.Id);

        builder.Property(c => c.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(c => c.NameTh)
            .HasColumnName("name_th")
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(c => c.NameEn)
            .HasColumnName("name_en")
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(c => c.IsActive)
            .HasColumnName("is_active")
            .HasDefaultValue(true)
            .IsRequired();

        var createdAt = builder.Property(c => c.CreatedAt)
            .HasColumnName("created_at")
            .IsRequired();

        var updatedAt = builder.Property(c => c.UpdatedAt)
            .HasColumnName("updated_at")
            .IsRequired();

        if (isSqlServer)
        {
            createdAt.HasColumnType("datetimeoffset(7)").HasDefaultValueSql("SYSDATETIMEOFFSET()");
            updatedAt.HasColumnType("datetimeoffset(7)").HasDefaultValueSql("SYSDATETIMEOFFSET()");
        }

        builder.Property(c => c.CreatedBy)
            .HasColumnName("created_by")
            .HasMaxLength(50)
            .HasDefaultValue("system")
            .IsRequired();

        builder.Property(c => c.UpdatedBy)
            .HasColumnName("updated_by")
            .HasMaxLength(50)
            .HasDefaultValue("system")
            .IsRequired();

        builder.HasIndex(c => c.NameTh)
            .HasDatabaseName("UX_categories_name_th")
            .IsUnique();

        builder.HasIndex(c => c.NameEn)
            .HasDatabaseName("UX_categories_name_en")
            .IsUnique();

        builder.HasIndex(c => c.IsActive)
            .HasDatabaseName("IX_categories_is_active");
    }
}
