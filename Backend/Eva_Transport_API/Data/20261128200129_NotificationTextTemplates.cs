using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Eva_Transport_API.Data;

/// <inheritdoc />
public partial class _20261128200129_NotificationTextTemplates : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "TextArgs",
            table: "Notifications",
            type: "nvarchar(2000)",
            maxLength: 2000,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "TextKey",
            table: "Notifications",
            type: "nvarchar(60)",
            maxLength: 60,
            nullable: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "TextArgs",
            table: "Notifications");

        migrationBuilder.DropColumn(
            name: "TextKey",
            table: "Notifications");
    }
}
