using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TodayTaskMini.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddSupportRequests : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "support_requests",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    user_id = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    username = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    request_type = table.Column<string>(type: "varchar(30)", unicode: false, maxLength: 30, nullable: false, defaultValue: "forgot_password"),
                    contact_info = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    message = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    status = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false, defaultValue: "pending"),
                    resolution_note = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    resolved_by = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    resolved_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: false, defaultValueSql: "SYSDATETIMEOFFSET()"),
                    updated_at = table.Column<DateTimeOffset>(type: "datetimeoffset(7)", nullable: false, defaultValueSql: "SYSDATETIMEOFFSET()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_support_requests", x => x.id);
                    table.CheckConstraint("CK_support_requests_status", "[status] IN ('pending', 'resolved')");
                    table.CheckConstraint("CK_support_requests_type", "[request_type] IN ('forgot_password', 'account_issue', 'other')");
                    table.ForeignKey(
                        name: "FK_support_requests_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id");
                });

            migrationBuilder.CreateIndex(
                name: "IX_support_requests_status_created_at",
                table: "support_requests",
                columns: new[] { "status", "created_at" });

            migrationBuilder.CreateIndex(
                name: "IX_support_requests_user_id",
                table: "support_requests",
                column: "user_id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "support_requests");
        }
    }
}
