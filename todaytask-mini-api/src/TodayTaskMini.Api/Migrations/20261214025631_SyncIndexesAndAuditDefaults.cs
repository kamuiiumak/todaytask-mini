using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TodayTaskMini.Api.Migrations
{
    /// <inheritdoc />
    public partial class SyncIndexesAndAuditDefaults : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "updated_by",
                table: "tasks",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "system",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "u-001");

            migrationBuilder.AlterColumn<string>(
                name: "created_by",
                table: "tasks",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "system",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "u-001");

            migrationBuilder.AlterColumn<string>(
                name: "updated_by",
                table: "projects",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "system",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "u-001");

            migrationBuilder.AlterColumn<string>(
                name: "created_by",
                table: "projects",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "system",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "u-001");

            migrationBuilder.AlterColumn<string>(
                name: "updated_by",
                table: "categories",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "system",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "u-001");

            migrationBuilder.AlterColumn<string>(
                name: "created_by",
                table: "categories",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "system",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "u-001");

            migrationBuilder.CreateIndex(
                name: "IX_projects_status",
                table: "projects",
                column: "status");

            migrationBuilder.CreateIndex(
                name: "IX_categories_is_active",
                table: "categories",
                column: "is_active");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_projects_status",
                table: "projects");

            migrationBuilder.DropIndex(
                name: "IX_categories_is_active",
                table: "categories");

            migrationBuilder.AlterColumn<string>(
                name: "updated_by",
                table: "tasks",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "u-001",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "system");

            migrationBuilder.AlterColumn<string>(
                name: "created_by",
                table: "tasks",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "u-001",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "system");

            migrationBuilder.AlterColumn<string>(
                name: "updated_by",
                table: "projects",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "u-001",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "system");

            migrationBuilder.AlterColumn<string>(
                name: "created_by",
                table: "projects",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "u-001",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "system");

            migrationBuilder.AlterColumn<string>(
                name: "updated_by",
                table: "categories",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "u-001",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "system");

            migrationBuilder.AlterColumn<string>(
                name: "created_by",
                table: "categories",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "u-001",
                oldClrType: typeof(string),
                oldType: "nvarchar(50)",
                oldMaxLength: 50,
                oldDefaultValue: "system");
        }
    }
}
