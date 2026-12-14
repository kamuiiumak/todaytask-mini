using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TodayTaskMini.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddRequestedPasswordHash : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "requested_password_hash",
                table: "support_requests",
                type: "nvarchar(255)",
                maxLength: 255,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "requested_password_hash",
                table: "support_requests");
        }
    }
}
