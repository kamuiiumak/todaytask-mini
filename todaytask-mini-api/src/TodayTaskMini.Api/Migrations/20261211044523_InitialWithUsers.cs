using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TodayTaskMini.Api.Migrations
{
    /// <inheritdoc />
    public partial class InitialWithUsers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "categories",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    name_th = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    name_en = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    is_active = table.Column<bool>(type: "bit", nullable: false, defaultValue: true),
                    created_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: false, defaultValueSql: "SYSDATETIMEOFFSET()"),
                    created_by = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, defaultValue: "u-001"),
                    updated_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: false, defaultValueSql: "SYSDATETIMEOFFSET()"),
                    updated_by = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, defaultValue: "u-001")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_categories", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "projects",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    code = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false),
                    name = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    color = table.Column<string>(type: "varchar(7)", unicode: false, maxLength: 7, nullable: false, defaultValue: "#28376E"),
                    status = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false, defaultValue: "active"),
                    created_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: false, defaultValueSql: "SYSDATETIMEOFFSET()"),
                    created_by = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, defaultValue: "u-001"),
                    updated_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: false, defaultValueSql: "SYSDATETIMEOFFSET()"),
                    updated_by = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, defaultValue: "u-001")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_projects", x => x.id);
                    table.CheckConstraint("CK_projects_status", "[status] IN ('active', 'on_hold', 'completed')");
                });

            migrationBuilder.CreateTable(
                name: "users",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    username = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    password_hash = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    display_name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    role = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false, defaultValue: "user"),
                    is_active = table.Column<bool>(type: "bit", nullable: false, defaultValue: true),
                    created_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: false, defaultValueSql: "SYSDATETIMEOFFSET()"),
                    created_by = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, defaultValue: "system"),
                    updated_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: false, defaultValueSql: "SYSDATETIMEOFFSET()"),
                    updated_by = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, defaultValue: "system")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_users", x => x.id);
                    table.CheckConstraint("CK_users_role", "[role] IN ('user', 'admin')");
                });

            migrationBuilder.CreateTable(
                name: "tasks",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    user_id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    project_id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    category_id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    title = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    description = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    task_date = table.Column<DateOnly>(type: "date", nullable: false),
                    duration = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: false, defaultValue: 0m),
                    completed_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: true),
                    closed_without_work_reason_code = table.Column<string>(type: "varchar(30)", unicode: false, maxLength: 30, nullable: true),
                    closed_without_work_note = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    deleted_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: true),
                    delete_reason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: false, defaultValueSql: "SYSDATETIMEOFFSET()"),
                    created_by = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, defaultValue: "u-001"),
                    updated_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: false, defaultValueSql: "SYSDATETIMEOFFSET()"),
                    updated_by = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, defaultValue: "u-001")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_tasks", x => x.id);
                    table.CheckConstraint("CK_tasks_closed_reason", "[closed_without_work_reason_code] IS NULL OR [closed_without_work_reason_code] IN ('cancelled_by_manager', 'forgot_to_do', 'insufficient_time', 'other')");
                    table.CheckConstraint("CK_tasks_duration_non_negative", "[duration] >= 0");
                    table.CheckConstraint("CK_tasks_duration_quarter_step", "[duration] * 4 = FLOOR([duration] * 4)");
                    table.CheckConstraint("CK_tasks_soft_delete_consistency", "([deleted_at] IS NULL AND [delete_reason] IS NULL) OR ([deleted_at] IS NOT NULL AND LEN(LTRIM(RTRIM([delete_reason]))) >= 10)");
                    table.ForeignKey(
                        name: "FK_tasks_categories_category_id",
                        column: x => x.category_id,
                        principalTable: "categories",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_tasks_projects_project_id",
                        column: x => x.project_id,
                        principalTable: "projects",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_tasks_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "UX_categories_name_en",
                table: "categories",
                column: "name_en",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_categories_name_th",
                table: "categories",
                column: "name_th",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_projects_code",
                table: "projects",
                column: "code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_tasks_category_id",
                table: "tasks",
                column: "category_id",
                filter: "[deleted_at] IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_tasks_deleted_at",
                table: "tasks",
                column: "deleted_at",
                filter: "[deleted_at] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_tasks_project_id",
                table: "tasks",
                column: "project_id",
                filter: "[deleted_at] IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_tasks_user_id_task_date_active",
                table: "tasks",
                columns: new[] { "user_id", "task_date" },
                filter: "[deleted_at] IS NULL")
                .Annotation("SqlServer:Include", new[] { "duration", "completed_at", "closed_without_work_reason_code", "project_id", "category_id" });

            migrationBuilder.CreateIndex(
                name: "IX_users_role_active",
                table: "users",
                columns: new[] { "role", "is_active" });

            migrationBuilder.CreateIndex(
                name: "UX_users_username",
                table: "users",
                column: "username",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "tasks");

            migrationBuilder.DropTable(
                name: "categories");

            migrationBuilder.DropTable(
                name: "projects");

            migrationBuilder.DropTable(
                name: "users");
        }
    }
}
