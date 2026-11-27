using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Eva_Transport_API.Data;

/// <inheritdoc />
public partial class _20261127213305_IdentityAndOperations : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // Safety guard: drivers gain a required CompanyId. Existing driver rows cannot be assigned to a
        // company automatically without guessing, so stop instead of corrupting data.
        migrationBuilder.Sql(@"IF EXISTS (SELECT 1 FROM [BusDrivers]) OR EXISTS (SELECT 1 FROM [TruckDrivers])
    THROW 50001, 'BusDrivers/TruckDrivers contain rows. Add the CompanyId column manually and assign companies before applying IdentityAndOperations (see SETUP_GUIDE.md).', 1;");

        migrationBuilder.DropForeignKey(
            name: "FK_Buses_Companies_CompanyId",
            table: "Buses");

        migrationBuilder.DropForeignKey(
            name: "FK_Employees_Companies_CompanyId",
            table: "Employees");

        migrationBuilder.DropForeignKey(
            name: "FK_Trucks_Companies_CompanyId",
            table: "Trucks");

        migrationBuilder.DropIndex(
            name: "IX_TruckTrips_TruckId",
            table: "TruckTrips");

        migrationBuilder.DropIndex(
            name: "IX_BusTrips_BusId",
            table: "BusTrips");

        migrationBuilder.AddColumn<DateTime>(
            name: "ActualEndTime",
            table: "TruckTrips",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "ActualStartTime",
            table: "TruckTrips",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "CargoDescription",
            table: "TruckTrips",
            type: "nvarchar(500)",
            maxLength: 500,
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "CreatedAt",
            table: "TruckTrips",
            type: "datetime2",
            nullable: false,
            defaultValueSql: "SYSUTCDATETIME()");

        migrationBuilder.AddColumn<double>(
            name: "DestinationLatitude",
            table: "TruckTrips",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "DestinationLongitude",
            table: "TruckTrips",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "DestinationName",
            table: "TruckTrips",
            type: "nvarchar(200)",
            maxLength: 200,
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "OriginLatitude",
            table: "TruckTrips",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "OriginLongitude",
            table: "TruckTrips",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "OriginName",
            table: "TruckTrips",
            type: "nvarchar(200)",
            maxLength: 200,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "StatusNote",
            table: "TruckTrips",
            type: "nvarchar(300)",
            maxLength: 300,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "TripStatus",
            table: "TruckTrips",
            type: "nvarchar(20)",
            maxLength: 20,
            nullable: false,
            defaultValue: "Scheduled");

        migrationBuilder.AddColumn<int>(
            name: "TruckDriverId",
            table: "TruckTrips",
            type: "int",
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "LastHeading",
            table: "Trucks",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "LastLatitude",
            table: "Trucks",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "LastLocationAt",
            table: "Trucks",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "LastLongitude",
            table: "Trucks",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "LastSpeedKmh",
            table: "Trucks",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "Model",
            table: "Trucks",
            type: "nvarchar(100)",
            maxLength: 100,
            nullable: true);

        migrationBuilder.AlterColumn<string>(
            name: "IssueDescription",
            table: "TruckReports",
            type: "nvarchar(1000)",
            maxLength: 1000,
            nullable: true,
            oldClrType: typeof(string),
            oldType: "nvarchar(200)",
            oldMaxLength: 200,
            oldNullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "CompletedAt",
            table: "TruckReports",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "CreatedByUserId",
            table: "TruckReports",
            type: "nvarchar(450)",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "MaintenanceStatus",
            table: "TruckReports",
            type: "nvarchar(20)",
            maxLength: 20,
            nullable: false,
            defaultValue: "Pending");

        migrationBuilder.AddColumn<string>(
            name: "Priority",
            table: "TruckReports",
            type: "nvarchar(20)",
            maxLength: 20,
            nullable: false,
            defaultValue: "Medium");

        migrationBuilder.AddColumn<int>(
            name: "ReportId",
            table: "TruckReports",
            type: "int",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "ResolutionNotes",
            table: "TruckReports",
            type: "nvarchar(1000)",
            maxLength: 1000,
            nullable: true);

        migrationBuilder.AlterColumn<string>(
            name: "Phone",
            table: "TruckDrivers",
            type: "nvarchar(20)",
            maxLength: 20,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "nvarchar(11)",
            oldMaxLength: 11);

        migrationBuilder.AddColumn<int>(
            name: "CompanyId",
            table: "TruckDrivers",
            type: "int",
            nullable: false,
            defaultValue: 0);

        migrationBuilder.AddColumn<string>(
            name: "Email",
            table: "TruckDrivers",
            type: "nvarchar(256)",
            maxLength: 256,
            nullable: true);

        migrationBuilder.AlterColumn<string>(
            name: "Phone",
            table: "Employees",
            type: "nvarchar(20)",
            maxLength: 20,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "nvarchar(11)",
            oldMaxLength: 11);

        migrationBuilder.AddColumn<string>(
            name: "Department",
            table: "Employees",
            type: "nvarchar(100)",
            maxLength: 100,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "Email",
            table: "Employees",
            type: "nvarchar(256)",
            maxLength: 256,
            nullable: true);

        migrationBuilder.AddColumn<bool>(
            name: "IsActive",
            table: "Employees",
            type: "bit",
            nullable: false,
            defaultValue: true);

        migrationBuilder.AddColumn<double>(
            name: "PickupLatitude",
            table: "Employees",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "PickupLongitude",
            table: "Employees",
            type: "float",
            nullable: true);

        migrationBuilder.AlterColumn<string>(
            name: "Phone",
            table: "Companies",
            type: "nvarchar(20)",
            maxLength: 20,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "nvarchar(11)",
            oldMaxLength: 11);

        migrationBuilder.AlterColumn<string>(
            name: "Name",
            table: "Companies",
            type: "nvarchar(100)",
            maxLength: 100,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "nvarchar(50)",
            oldMaxLength: 50);

        migrationBuilder.AddColumn<DateTime>(
            name: "CreatedAt",
            table: "Companies",
            type: "datetime2",
            nullable: false,
            defaultValueSql: "SYSUTCDATETIME()");

        migrationBuilder.AddColumn<string>(
            name: "Email",
            table: "Companies",
            type: "nvarchar(256)",
            maxLength: 256,
            nullable: true);

        migrationBuilder.AddColumn<bool>(
            name: "IsActive",
            table: "Companies",
            type: "bit",
            nullable: false,
            defaultValue: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "ActualEndTime",
            table: "BusTrips",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "ActualStartTime",
            table: "BusTrips",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "BusDriverId",
            table: "BusTrips",
            type: "int",
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "CreatedAt",
            table: "BusTrips",
            type: "datetime2",
            nullable: false,
            defaultValueSql: "SYSUTCDATETIME()");

        migrationBuilder.AddColumn<double>(
            name: "DestinationLatitude",
            table: "BusTrips",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "DestinationLongitude",
            table: "BusTrips",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "DestinationName",
            table: "BusTrips",
            type: "nvarchar(200)",
            maxLength: 200,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "RouteName",
            table: "BusTrips",
            type: "nvarchar(100)",
            maxLength: 100,
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "StartLatitude",
            table: "BusTrips",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "StartLocationName",
            table: "BusTrips",
            type: "nvarchar(200)",
            maxLength: 200,
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "StartLongitude",
            table: "BusTrips",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "StatusNote",
            table: "BusTrips",
            type: "nvarchar(300)",
            maxLength: 300,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "TripStatus",
            table: "BusTrips",
            type: "nvarchar(20)",
            maxLength: 20,
            nullable: false,
            defaultValue: "Scheduled");

        migrationBuilder.AddColumn<DateTime>(
            name: "PickedUpAt",
            table: "BusTripEmployee",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "PickupOrder",
            table: "BusTripEmployee",
            type: "int",
            nullable: false,
            defaultValue: 0);

        migrationBuilder.AddColumn<string>(
            name: "PickupStatus",
            table: "BusTripEmployee",
            type: "nvarchar(20)",
            maxLength: 20,
            nullable: false,
            defaultValue: "Waiting");

        migrationBuilder.AlterColumn<string>(
            name: "IssueDescription",
            table: "BusReports",
            type: "nvarchar(1000)",
            maxLength: 1000,
            nullable: true,
            oldClrType: typeof(string),
            oldType: "nvarchar(200)",
            oldMaxLength: 200,
            oldNullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "CompletedAt",
            table: "BusReports",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "CreatedByUserId",
            table: "BusReports",
            type: "nvarchar(450)",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "MaintenanceStatus",
            table: "BusReports",
            type: "nvarchar(20)",
            maxLength: 20,
            nullable: false,
            defaultValue: "Pending");

        migrationBuilder.AddColumn<string>(
            name: "Priority",
            table: "BusReports",
            type: "nvarchar(20)",
            maxLength: 20,
            nullable: false,
            defaultValue: "Medium");

        migrationBuilder.AddColumn<int>(
            name: "ReportId",
            table: "BusReports",
            type: "int",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "ResolutionNotes",
            table: "BusReports",
            type: "nvarchar(1000)",
            maxLength: 1000,
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "LastHeading",
            table: "Buses",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "LastLatitude",
            table: "Buses",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "LastLocationAt",
            table: "Buses",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "LastLongitude",
            table: "Buses",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<double>(
            name: "LastSpeedKmh",
            table: "Buses",
            type: "float",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "Model",
            table: "Buses",
            type: "nvarchar(100)",
            maxLength: 100,
            nullable: true);

        migrationBuilder.AlterColumn<string>(
            name: "Phone",
            table: "BusDrivers",
            type: "nvarchar(20)",
            maxLength: 20,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "nvarchar(11)",
            oldMaxLength: 11);

        migrationBuilder.AddColumn<int>(
            name: "CompanyId",
            table: "BusDrivers",
            type: "int",
            nullable: false,
            defaultValue: 0);

        migrationBuilder.AddColumn<string>(
            name: "Email",
            table: "BusDrivers",
            type: "nvarchar(256)",
            maxLength: 256,
            nullable: true);

        migrationBuilder.CreateTable(
            name: "AspNetRoles",
            columns: table => new
            {
                Id = table.Column<string>(type: "nvarchar(450)", nullable: false),
                Name = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                NormalizedName = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                ConcurrencyStamp = table.Column<string>(type: "nvarchar(max)", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AspNetRoles", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "AspNetUsers",
            columns: table => new
            {
                Id = table.Column<string>(type: "nvarchar(450)", nullable: false),
                FullName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false, defaultValue: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "SYSUTCDATETIME()"),
                LastLoginAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                CompanyId = table.Column<int>(type: "int", nullable: true),
                EmployeeId = table.Column<int>(type: "int", nullable: true),
                BusDriverId = table.Column<int>(type: "int", nullable: true),
                TruckDriverId = table.Column<int>(type: "int", nullable: true),
                UserName = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                NormalizedUserName = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                Email = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                NormalizedEmail = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                EmailConfirmed = table.Column<bool>(type: "bit", nullable: false),
                PasswordHash = table.Column<string>(type: "nvarchar(max)", nullable: true),
                SecurityStamp = table.Column<string>(type: "nvarchar(max)", nullable: true),
                ConcurrencyStamp = table.Column<string>(type: "nvarchar(max)", nullable: true),
                PhoneNumber = table.Column<string>(type: "nvarchar(max)", nullable: true),
                PhoneNumberConfirmed = table.Column<bool>(type: "bit", nullable: false),
                TwoFactorEnabled = table.Column<bool>(type: "bit", nullable: false),
                LockoutEnd = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                LockoutEnabled = table.Column<bool>(type: "bit", nullable: false),
                AccessFailedCount = table.Column<int>(type: "int", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AspNetUsers", x => x.Id);
                table.ForeignKey(
                    name: "FK_AspNetUsers_BusDrivers_BusDriverId",
                    column: x => x.BusDriverId,
                    principalTable: "BusDrivers",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_AspNetUsers_Companies_CompanyId",
                    column: x => x.CompanyId,
                    principalTable: "Companies",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_AspNetUsers_Employees_EmployeeId",
                    column: x => x.EmployeeId,
                    principalTable: "Employees",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_AspNetUsers_TruckDrivers_TruckDriverId",
                    column: x => x.TruckDriverId,
                    principalTable: "TruckDrivers",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateTable(
            name: "AspNetRoleClaims",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                RoleId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                ClaimType = table.Column<string>(type: "nvarchar(max)", nullable: true),
                ClaimValue = table.Column<string>(type: "nvarchar(max)", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AspNetRoleClaims", x => x.Id);
                table.ForeignKey(
                    name: "FK_AspNetRoleClaims_AspNetRoles_RoleId",
                    column: x => x.RoleId,
                    principalTable: "AspNetRoles",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "AccountInvitations",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                TokenHash = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                AcceptedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                RevokedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                CreatedByUserId = table.Column<string>(type: "nvarchar(450)", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AccountInvitations", x => x.Id);
                table.ForeignKey(
                    name: "FK_AccountInvitations_AspNetUsers_CreatedByUserId",
                    column: x => x.CreatedByUserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_AccountInvitations_AspNetUsers_UserId",
                    column: x => x.UserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "AspNetUserClaims",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                ClaimType = table.Column<string>(type: "nvarchar(max)", nullable: true),
                ClaimValue = table.Column<string>(type: "nvarchar(max)", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AspNetUserClaims", x => x.Id);
                table.ForeignKey(
                    name: "FK_AspNetUserClaims_AspNetUsers_UserId",
                    column: x => x.UserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "AspNetUserLogins",
            columns: table => new
            {
                LoginProvider = table.Column<string>(type: "nvarchar(450)", nullable: false),
                ProviderKey = table.Column<string>(type: "nvarchar(450)", nullable: false),
                ProviderDisplayName = table.Column<string>(type: "nvarchar(max)", nullable: true),
                UserId = table.Column<string>(type: "nvarchar(450)", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AspNetUserLogins", x => new { x.LoginProvider, x.ProviderKey });
                table.ForeignKey(
                    name: "FK_AspNetUserLogins_AspNetUsers_UserId",
                    column: x => x.UserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "AspNetUserRoles",
            columns: table => new
            {
                UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                RoleId = table.Column<string>(type: "nvarchar(450)", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AspNetUserRoles", x => new { x.UserId, x.RoleId });
                table.ForeignKey(
                    name: "FK_AspNetUserRoles_AspNetRoles_RoleId",
                    column: x => x.RoleId,
                    principalTable: "AspNetRoles",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "FK_AspNetUserRoles_AspNetUsers_UserId",
                    column: x => x.UserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "AspNetUserTokens",
            columns: table => new
            {
                UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                LoginProvider = table.Column<string>(type: "nvarchar(450)", nullable: false),
                Name = table.Column<string>(type: "nvarchar(450)", nullable: false),
                Value = table.Column<string>(type: "nvarchar(max)", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AspNetUserTokens", x => new { x.UserId, x.LoginProvider, x.Name });
                table.ForeignKey(
                    name: "FK_AspNetUserTokens_AspNetUsers_UserId",
                    column: x => x.UserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "Conversations",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                CompanyId = table.Column<int>(type: "int", nullable: true),
                Title = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                IsGroup = table.Column<bool>(type: "bit", nullable: false),
                CreatedByUserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                LastMessageAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Conversations", x => x.Id);
                table.ForeignKey(
                    name: "FK_Conversations_AspNetUsers_CreatedByUserId",
                    column: x => x.CreatedByUserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_Conversations_Companies_CompanyId",
                    column: x => x.CompanyId,
                    principalTable: "Companies",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateTable(
            name: "Notifications",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                Type = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                Title = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                Message = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                Link = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                EntityType = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                EntityId = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                IsRead = table.Column<bool>(type: "bit", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ReadAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Notifications", x => x.Id);
                table.ForeignKey(
                    name: "FK_Notifications_AspNetUsers_UserId",
                    column: x => x.UserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "RefreshTokens",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                TokenHash = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                RevokedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                RevokedReason = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                ReplacedByTokenHash = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: true),
                CreatedByIp = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_RefreshTokens", x => x.Id);
                table.ForeignKey(
                    name: "FK_RefreshTokens_AspNetUsers_UserId",
                    column: x => x.UserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "Reports",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Type = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                Title = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                Description = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                Priority = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                CompanyId = table.Column<int>(type: "int", nullable: false),
                BusId = table.Column<int>(type: "int", nullable: true),
                TruckId = table.Column<int>(type: "int", nullable: true),
                BusTripId = table.Column<int>(type: "int", nullable: true),
                TruckTripId = table.Column<int>(type: "int", nullable: true),
                Latitude = table.Column<double>(type: "float", nullable: true),
                Longitude = table.Column<double>(type: "float", nullable: true),
                CreatedByUserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                AssignedToUserId = table.Column<string>(type: "nvarchar(450)", nullable: true),
                ResolutionDetails = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "SYSUTCDATETIME()"),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                ResolvedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                ClosedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Reports", x => x.Id);
                table.ForeignKey(
                    name: "FK_Reports_AspNetUsers_AssignedToUserId",
                    column: x => x.AssignedToUserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_Reports_AspNetUsers_CreatedByUserId",
                    column: x => x.CreatedByUserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_Reports_BusTrips_BusTripId",
                    column: x => x.BusTripId,
                    principalTable: "BusTrips",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_Reports_Buses_BusId",
                    column: x => x.BusId,
                    principalTable: "Buses",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_Reports_Companies_CompanyId",
                    column: x => x.CompanyId,
                    principalTable: "Companies",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_Reports_TruckTrips_TruckTripId",
                    column: x => x.TruckTripId,
                    principalTable: "TruckTrips",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_Reports_Trucks_TruckId",
                    column: x => x.TruckId,
                    principalTable: "Trucks",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateTable(
            name: "VehicleLocations",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                VehicleType = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                BusId = table.Column<int>(type: "int", nullable: true),
                TruckId = table.Column<int>(type: "int", nullable: true),
                BusTripId = table.Column<int>(type: "int", nullable: true),
                TruckTripId = table.Column<int>(type: "int", nullable: true),
                Latitude = table.Column<double>(type: "float", nullable: false),
                Longitude = table.Column<double>(type: "float", nullable: false),
                AccuracyMeters = table.Column<double>(type: "float", nullable: true),
                SpeedKmh = table.Column<double>(type: "float", nullable: true),
                Heading = table.Column<double>(type: "float", nullable: true),
                RecordedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ReceivedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ReportedByUserId = table.Column<string>(type: "nvarchar(450)", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_VehicleLocations", x => x.Id);
                table.CheckConstraint("CK_VehicleLocations_Coordinates", "[Latitude] BETWEEN -90 AND 90 AND [Longitude] BETWEEN -180 AND 180");
                table.ForeignKey(
                    name: "FK_VehicleLocations_AspNetUsers_ReportedByUserId",
                    column: x => x.ReportedByUserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_VehicleLocations_BusTrips_BusTripId",
                    column: x => x.BusTripId,
                    principalTable: "BusTrips",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_VehicleLocations_Buses_BusId",
                    column: x => x.BusId,
                    principalTable: "Buses",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "FK_VehicleLocations_TruckTrips_TruckTripId",
                    column: x => x.TruckTripId,
                    principalTable: "TruckTrips",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_VehicleLocations_Trucks_TruckId",
                    column: x => x.TruckId,
                    principalTable: "Trucks",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "ConversationParticipants",
            columns: table => new
            {
                ConversationId = table.Column<int>(type: "int", nullable: false),
                UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                JoinedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                LastReadAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ConversationParticipants", x => new { x.ConversationId, x.UserId });
                table.ForeignKey(
                    name: "FK_ConversationParticipants_AspNetUsers_UserId",
                    column: x => x.UserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "FK_ConversationParticipants_Conversations_ConversationId",
                    column: x => x.ConversationId,
                    principalTable: "Conversations",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "Messages",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ConversationId = table.Column<int>(type: "int", nullable: false),
                SenderUserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                Content = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false),
                SentAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Messages", x => x.Id);
                table.ForeignKey(
                    name: "FK_Messages_AspNetUsers_SenderUserId",
                    column: x => x.SenderUserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_Messages_Conversations_ConversationId",
                    column: x => x.ConversationId,
                    principalTable: "Conversations",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "Attachments",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ReportId = table.Column<int>(type: "int", nullable: false),
                OriginalFileName = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                StoredFileName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                ContentType = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                SizeBytes = table.Column<long>(type: "bigint", nullable: false),
                UploadedByUserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Attachments", x => x.Id);
                table.ForeignKey(
                    name: "FK_Attachments_AspNetUsers_UploadedByUserId",
                    column: x => x.UploadedByUserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_Attachments_Reports_ReportId",
                    column: x => x.ReportId,
                    principalTable: "Reports",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "ReportHistory",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ReportId = table.Column<int>(type: "int", nullable: false),
                ChangedByUserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                Action = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                FromStatus = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                ToStatus = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                Note = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ReportHistory", x => x.Id);
                table.ForeignKey(
                    name: "FK_ReportHistory_AspNetUsers_ChangedByUserId",
                    column: x => x.ChangedByUserId,
                    principalTable: "AspNetUsers",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_ReportHistory_Reports_ReportId",
                    column: x => x.ReportId,
                    principalTable: "Reports",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_TruckTrips_TripStatus",
            table: "TruckTrips",
            column: "TripStatus");

        migrationBuilder.CreateIndex(
            name: "IX_TruckTrips_TruckDriverId",
            table: "TruckTrips",
            column: "TruckDriverId");

        migrationBuilder.CreateIndex(
            name: "IX_TruckTrips_TruckId_StartTime",
            table: "TruckTrips",
            columns: new[] { "TruckId", "StartTime" });

        migrationBuilder.CreateIndex(
            name: "IX_Trucks_PlateNumber",
            table: "Trucks",
            column: "PlateNumber",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_TruckReports_CreatedByUserId",
            table: "TruckReports",
            column: "CreatedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_TruckReports_MaintenanceStatus",
            table: "TruckReports",
            column: "MaintenanceStatus");

        migrationBuilder.CreateIndex(
            name: "IX_TruckReports_ReportId",
            table: "TruckReports",
            column: "ReportId");

        migrationBuilder.CreateIndex(
            name: "IX_TruckDrivers_CompanyId",
            table: "TruckDrivers",
            column: "CompanyId");

        migrationBuilder.CreateIndex(
            name: "IX_TruckDrivers_LicenseNumber",
            table: "TruckDrivers",
            column: "LicenseNumber",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Employees_Name",
            table: "Employees",
            column: "Name");

        migrationBuilder.CreateIndex(
            name: "IX_Companies_Name",
            table: "Companies",
            column: "Name",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_BusTrips_BusDriverId",
            table: "BusTrips",
            column: "BusDriverId");

        migrationBuilder.CreateIndex(
            name: "IX_BusTrips_BusId_StartTime",
            table: "BusTrips",
            columns: new[] { "BusId", "StartTime" });

        migrationBuilder.CreateIndex(
            name: "IX_BusTrips_TripStatus",
            table: "BusTrips",
            column: "TripStatus");

        migrationBuilder.CreateIndex(
            name: "IX_BusReports_CreatedByUserId",
            table: "BusReports",
            column: "CreatedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_BusReports_MaintenanceStatus",
            table: "BusReports",
            column: "MaintenanceStatus");

        migrationBuilder.CreateIndex(
            name: "IX_BusReports_ReportId",
            table: "BusReports",
            column: "ReportId");

        migrationBuilder.CreateIndex(
            name: "IX_Buses_PlateNumber",
            table: "Buses",
            column: "PlateNumber",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_BusDrivers_CompanyId",
            table: "BusDrivers",
            column: "CompanyId");

        migrationBuilder.CreateIndex(
            name: "IX_BusDrivers_LicenseNumber",
            table: "BusDrivers",
            column: "LicenseNumber",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_AccountInvitations_CreatedByUserId",
            table: "AccountInvitations",
            column: "CreatedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_AccountInvitations_TokenHash",
            table: "AccountInvitations",
            column: "TokenHash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_AccountInvitations_UserId",
            table: "AccountInvitations",
            column: "UserId");

        migrationBuilder.CreateIndex(
            name: "IX_AspNetRoleClaims_RoleId",
            table: "AspNetRoleClaims",
            column: "RoleId");

        migrationBuilder.CreateIndex(
            name: "RoleNameIndex",
            table: "AspNetRoles",
            column: "NormalizedName",
            unique: true,
            filter: "[NormalizedName] IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_AspNetUserClaims_UserId",
            table: "AspNetUserClaims",
            column: "UserId");

        migrationBuilder.CreateIndex(
            name: "IX_AspNetUserLogins_UserId",
            table: "AspNetUserLogins",
            column: "UserId");

        migrationBuilder.CreateIndex(
            name: "IX_AspNetUserRoles_RoleId",
            table: "AspNetUserRoles",
            column: "RoleId");

        migrationBuilder.CreateIndex(
            name: "EmailIndex",
            table: "AspNetUsers",
            column: "NormalizedEmail");

        migrationBuilder.CreateIndex(
            name: "IX_AspNetUsers_BusDriverId",
            table: "AspNetUsers",
            column: "BusDriverId",
            unique: true,
            filter: "[BusDriverId] IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_AspNetUsers_CompanyId",
            table: "AspNetUsers",
            column: "CompanyId");

        migrationBuilder.CreateIndex(
            name: "IX_AspNetUsers_EmployeeId",
            table: "AspNetUsers",
            column: "EmployeeId",
            unique: true,
            filter: "[EmployeeId] IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_AspNetUsers_TruckDriverId",
            table: "AspNetUsers",
            column: "TruckDriverId",
            unique: true,
            filter: "[TruckDriverId] IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "UserNameIndex",
            table: "AspNetUsers",
            column: "NormalizedUserName",
            unique: true,
            filter: "[NormalizedUserName] IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_Attachments_ReportId",
            table: "Attachments",
            column: "ReportId");

        migrationBuilder.CreateIndex(
            name: "IX_Attachments_StoredFileName",
            table: "Attachments",
            column: "StoredFileName",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Attachments_UploadedByUserId",
            table: "Attachments",
            column: "UploadedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_ConversationParticipants_UserId",
            table: "ConversationParticipants",
            column: "UserId");

        migrationBuilder.CreateIndex(
            name: "IX_Conversations_CompanyId",
            table: "Conversations",
            column: "CompanyId");

        migrationBuilder.CreateIndex(
            name: "IX_Conversations_CreatedByUserId",
            table: "Conversations",
            column: "CreatedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_Conversations_LastMessageAt",
            table: "Conversations",
            column: "LastMessageAt");

        migrationBuilder.CreateIndex(
            name: "IX_Messages_ConversationId_SentAt",
            table: "Messages",
            columns: new[] { "ConversationId", "SentAt" });

        migrationBuilder.CreateIndex(
            name: "IX_Messages_SenderUserId",
            table: "Messages",
            column: "SenderUserId");

        migrationBuilder.CreateIndex(
            name: "IX_Notifications_UserId_IsRead_CreatedAt",
            table: "Notifications",
            columns: new[] { "UserId", "IsRead", "CreatedAt" });

        migrationBuilder.CreateIndex(
            name: "IX_RefreshTokens_TokenHash",
            table: "RefreshTokens",
            column: "TokenHash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_RefreshTokens_UserId",
            table: "RefreshTokens",
            column: "UserId");

        migrationBuilder.CreateIndex(
            name: "IX_ReportHistory_ChangedByUserId",
            table: "ReportHistory",
            column: "ChangedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_ReportHistory_ReportId",
            table: "ReportHistory",
            column: "ReportId");

        migrationBuilder.CreateIndex(
            name: "IX_Reports_AssignedToUserId",
            table: "Reports",
            column: "AssignedToUserId");

        migrationBuilder.CreateIndex(
            name: "IX_Reports_BusId",
            table: "Reports",
            column: "BusId");

        migrationBuilder.CreateIndex(
            name: "IX_Reports_BusTripId",
            table: "Reports",
            column: "BusTripId");

        migrationBuilder.CreateIndex(
            name: "IX_Reports_CompanyId_Status_CreatedAt",
            table: "Reports",
            columns: new[] { "CompanyId", "Status", "CreatedAt" });

        migrationBuilder.CreateIndex(
            name: "IX_Reports_CreatedByUserId",
            table: "Reports",
            column: "CreatedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_Reports_TruckId",
            table: "Reports",
            column: "TruckId");

        migrationBuilder.CreateIndex(
            name: "IX_Reports_TruckTripId",
            table: "Reports",
            column: "TruckTripId");

        migrationBuilder.CreateIndex(
            name: "IX_Reports_Type",
            table: "Reports",
            column: "Type");

        migrationBuilder.CreateIndex(
            name: "IX_VehicleLocations_BusId_RecordedAt",
            table: "VehicleLocations",
            columns: new[] { "BusId", "RecordedAt" });

        migrationBuilder.CreateIndex(
            name: "IX_VehicleLocations_BusTripId",
            table: "VehicleLocations",
            column: "BusTripId");

        migrationBuilder.CreateIndex(
            name: "IX_VehicleLocations_ReportedByUserId",
            table: "VehicleLocations",
            column: "ReportedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_VehicleLocations_TruckId_RecordedAt",
            table: "VehicleLocations",
            columns: new[] { "TruckId", "RecordedAt" });

        migrationBuilder.CreateIndex(
            name: "IX_VehicleLocations_TruckTripId",
            table: "VehicleLocations",
            column: "TruckTripId");

        migrationBuilder.AddForeignKey(
            name: "FK_BusDrivers_Companies_CompanyId",
            table: "BusDrivers",
            column: "CompanyId",
            principalTable: "Companies",
            principalColumn: "Id");

        migrationBuilder.AddForeignKey(
            name: "FK_Buses_Companies_CompanyId",
            table: "Buses",
            column: "CompanyId",
            principalTable: "Companies",
            principalColumn: "Id");

        migrationBuilder.AddForeignKey(
            name: "FK_BusReports_AspNetUsers_CreatedByUserId",
            table: "BusReports",
            column: "CreatedByUserId",
            principalTable: "AspNetUsers",
            principalColumn: "Id");

        migrationBuilder.AddForeignKey(
            name: "FK_BusReports_Reports_ReportId",
            table: "BusReports",
            column: "ReportId",
            principalTable: "Reports",
            principalColumn: "Id");

        migrationBuilder.AddForeignKey(
            name: "FK_BusTrips_BusDrivers_BusDriverId",
            table: "BusTrips",
            column: "BusDriverId",
            principalTable: "BusDrivers",
            principalColumn: "Id");

        migrationBuilder.AddForeignKey(
            name: "FK_Employees_Companies_CompanyId",
            table: "Employees",
            column: "CompanyId",
            principalTable: "Companies",
            principalColumn: "Id");

        migrationBuilder.AddForeignKey(
            name: "FK_TruckDrivers_Companies_CompanyId",
            table: "TruckDrivers",
            column: "CompanyId",
            principalTable: "Companies",
            principalColumn: "Id");

        migrationBuilder.AddForeignKey(
            name: "FK_TruckReports_AspNetUsers_CreatedByUserId",
            table: "TruckReports",
            column: "CreatedByUserId",
            principalTable: "AspNetUsers",
            principalColumn: "Id");

        migrationBuilder.AddForeignKey(
            name: "FK_TruckReports_Reports_ReportId",
            table: "TruckReports",
            column: "ReportId",
            principalTable: "Reports",
            principalColumn: "Id");

        migrationBuilder.AddForeignKey(
            name: "FK_Trucks_Companies_CompanyId",
            table: "Trucks",
            column: "CompanyId",
            principalTable: "Companies",
            principalColumn: "Id");

        migrationBuilder.AddForeignKey(
            name: "FK_TruckTrips_TruckDrivers_TruckDriverId",
            table: "TruckTrips",
            column: "TruckDriverId",
            principalTable: "TruckDrivers",
            principalColumn: "Id");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "FK_BusDrivers_Companies_CompanyId",
            table: "BusDrivers");

        migrationBuilder.DropForeignKey(
            name: "FK_Buses_Companies_CompanyId",
            table: "Buses");

        migrationBuilder.DropForeignKey(
            name: "FK_BusReports_AspNetUsers_CreatedByUserId",
            table: "BusReports");

        migrationBuilder.DropForeignKey(
            name: "FK_BusReports_Reports_ReportId",
            table: "BusReports");

        migrationBuilder.DropForeignKey(
            name: "FK_BusTrips_BusDrivers_BusDriverId",
            table: "BusTrips");

        migrationBuilder.DropForeignKey(
            name: "FK_Employees_Companies_CompanyId",
            table: "Employees");

        migrationBuilder.DropForeignKey(
            name: "FK_TruckDrivers_Companies_CompanyId",
            table: "TruckDrivers");

        migrationBuilder.DropForeignKey(
            name: "FK_TruckReports_AspNetUsers_CreatedByUserId",
            table: "TruckReports");

        migrationBuilder.DropForeignKey(
            name: "FK_TruckReports_Reports_ReportId",
            table: "TruckReports");

        migrationBuilder.DropForeignKey(
            name: "FK_Trucks_Companies_CompanyId",
            table: "Trucks");

        migrationBuilder.DropForeignKey(
            name: "FK_TruckTrips_TruckDrivers_TruckDriverId",
            table: "TruckTrips");

        migrationBuilder.DropTable(
            name: "AccountInvitations");

        migrationBuilder.DropTable(
            name: "AspNetRoleClaims");

        migrationBuilder.DropTable(
            name: "AspNetUserClaims");

        migrationBuilder.DropTable(
            name: "AspNetUserLogins");

        migrationBuilder.DropTable(
            name: "AspNetUserRoles");

        migrationBuilder.DropTable(
            name: "AspNetUserTokens");

        migrationBuilder.DropTable(
            name: "Attachments");

        migrationBuilder.DropTable(
            name: "ConversationParticipants");

        migrationBuilder.DropTable(
            name: "Messages");

        migrationBuilder.DropTable(
            name: "Notifications");

        migrationBuilder.DropTable(
            name: "RefreshTokens");

        migrationBuilder.DropTable(
            name: "ReportHistory");

        migrationBuilder.DropTable(
            name: "VehicleLocations");

        migrationBuilder.DropTable(
            name: "AspNetRoles");

        migrationBuilder.DropTable(
            name: "Conversations");

        migrationBuilder.DropTable(
            name: "Reports");

        migrationBuilder.DropTable(
            name: "AspNetUsers");

        migrationBuilder.DropIndex(
            name: "IX_TruckTrips_TripStatus",
            table: "TruckTrips");

        migrationBuilder.DropIndex(
            name: "IX_TruckTrips_TruckDriverId",
            table: "TruckTrips");

        migrationBuilder.DropIndex(
            name: "IX_TruckTrips_TruckId_StartTime",
            table: "TruckTrips");

        migrationBuilder.DropIndex(
            name: "IX_Trucks_PlateNumber",
            table: "Trucks");

        migrationBuilder.DropIndex(
            name: "IX_TruckReports_CreatedByUserId",
            table: "TruckReports");

        migrationBuilder.DropIndex(
            name: "IX_TruckReports_MaintenanceStatus",
            table: "TruckReports");

        migrationBuilder.DropIndex(
            name: "IX_TruckReports_ReportId",
            table: "TruckReports");

        migrationBuilder.DropIndex(
            name: "IX_TruckDrivers_CompanyId",
            table: "TruckDrivers");

        migrationBuilder.DropIndex(
            name: "IX_TruckDrivers_LicenseNumber",
            table: "TruckDrivers");

        migrationBuilder.DropIndex(
            name: "IX_Employees_Name",
            table: "Employees");

        migrationBuilder.DropIndex(
            name: "IX_Companies_Name",
            table: "Companies");

        migrationBuilder.DropIndex(
            name: "IX_BusTrips_BusDriverId",
            table: "BusTrips");

        migrationBuilder.DropIndex(
            name: "IX_BusTrips_BusId_StartTime",
            table: "BusTrips");

        migrationBuilder.DropIndex(
            name: "IX_BusTrips_TripStatus",
            table: "BusTrips");

        migrationBuilder.DropIndex(
            name: "IX_BusReports_CreatedByUserId",
            table: "BusReports");

        migrationBuilder.DropIndex(
            name: "IX_BusReports_MaintenanceStatus",
            table: "BusReports");

        migrationBuilder.DropIndex(
            name: "IX_BusReports_ReportId",
            table: "BusReports");

        migrationBuilder.DropIndex(
            name: "IX_Buses_PlateNumber",
            table: "Buses");

        migrationBuilder.DropIndex(
            name: "IX_BusDrivers_CompanyId",
            table: "BusDrivers");

        migrationBuilder.DropIndex(
            name: "IX_BusDrivers_LicenseNumber",
            table: "BusDrivers");

        migrationBuilder.DropColumn(
            name: "ActualEndTime",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "ActualStartTime",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "CargoDescription",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "CreatedAt",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "DestinationLatitude",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "DestinationLongitude",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "DestinationName",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "OriginLatitude",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "OriginLongitude",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "OriginName",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "StatusNote",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "TripStatus",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "TruckDriverId",
            table: "TruckTrips");

        migrationBuilder.DropColumn(
            name: "LastHeading",
            table: "Trucks");

        migrationBuilder.DropColumn(
            name: "LastLatitude",
            table: "Trucks");

        migrationBuilder.DropColumn(
            name: "LastLocationAt",
            table: "Trucks");

        migrationBuilder.DropColumn(
            name: "LastLongitude",
            table: "Trucks");

        migrationBuilder.DropColumn(
            name: "LastSpeedKmh",
            table: "Trucks");

        migrationBuilder.DropColumn(
            name: "Model",
            table: "Trucks");

        migrationBuilder.DropColumn(
            name: "CompletedAt",
            table: "TruckReports");

        migrationBuilder.DropColumn(
            name: "CreatedByUserId",
            table: "TruckReports");

        migrationBuilder.DropColumn(
            name: "MaintenanceStatus",
            table: "TruckReports");

        migrationBuilder.DropColumn(
            name: "Priority",
            table: "TruckReports");

        migrationBuilder.DropColumn(
            name: "ReportId",
            table: "TruckReports");

        migrationBuilder.DropColumn(
            name: "ResolutionNotes",
            table: "TruckReports");

        migrationBuilder.DropColumn(
            name: "CompanyId",
            table: "TruckDrivers");

        migrationBuilder.DropColumn(
            name: "Email",
            table: "TruckDrivers");

        migrationBuilder.DropColumn(
            name: "Department",
            table: "Employees");

        migrationBuilder.DropColumn(
            name: "Email",
            table: "Employees");

        migrationBuilder.DropColumn(
            name: "IsActive",
            table: "Employees");

        migrationBuilder.DropColumn(
            name: "PickupLatitude",
            table: "Employees");

        migrationBuilder.DropColumn(
            name: "PickupLongitude",
            table: "Employees");

        migrationBuilder.DropColumn(
            name: "CreatedAt",
            table: "Companies");

        migrationBuilder.DropColumn(
            name: "Email",
            table: "Companies");

        migrationBuilder.DropColumn(
            name: "IsActive",
            table: "Companies");

        migrationBuilder.DropColumn(
            name: "ActualEndTime",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "ActualStartTime",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "BusDriverId",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "CreatedAt",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "DestinationLatitude",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "DestinationLongitude",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "DestinationName",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "RouteName",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "StartLatitude",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "StartLocationName",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "StartLongitude",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "StatusNote",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "TripStatus",
            table: "BusTrips");

        migrationBuilder.DropColumn(
            name: "PickedUpAt",
            table: "BusTripEmployee");

        migrationBuilder.DropColumn(
            name: "PickupOrder",
            table: "BusTripEmployee");

        migrationBuilder.DropColumn(
            name: "PickupStatus",
            table: "BusTripEmployee");

        migrationBuilder.DropColumn(
            name: "CompletedAt",
            table: "BusReports");

        migrationBuilder.DropColumn(
            name: "CreatedByUserId",
            table: "BusReports");

        migrationBuilder.DropColumn(
            name: "MaintenanceStatus",
            table: "BusReports");

        migrationBuilder.DropColumn(
            name: "Priority",
            table: "BusReports");

        migrationBuilder.DropColumn(
            name: "ReportId",
            table: "BusReports");

        migrationBuilder.DropColumn(
            name: "ResolutionNotes",
            table: "BusReports");

        migrationBuilder.DropColumn(
            name: "LastHeading",
            table: "Buses");

        migrationBuilder.DropColumn(
            name: "LastLatitude",
            table: "Buses");

        migrationBuilder.DropColumn(
            name: "LastLocationAt",
            table: "Buses");

        migrationBuilder.DropColumn(
            name: "LastLongitude",
            table: "Buses");

        migrationBuilder.DropColumn(
            name: "LastSpeedKmh",
            table: "Buses");

        migrationBuilder.DropColumn(
            name: "Model",
            table: "Buses");

        migrationBuilder.DropColumn(
            name: "CompanyId",
            table: "BusDrivers");

        migrationBuilder.DropColumn(
            name: "Email",
            table: "BusDrivers");

        migrationBuilder.AlterColumn<string>(
            name: "IssueDescription",
            table: "TruckReports",
            type: "nvarchar(200)",
            maxLength: 200,
            nullable: true,
            oldClrType: typeof(string),
            oldType: "nvarchar(1000)",
            oldMaxLength: 1000,
            oldNullable: true);

        migrationBuilder.AlterColumn<string>(
            name: "Phone",
            table: "TruckDrivers",
            type: "nvarchar(11)",
            maxLength: 11,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "nvarchar(20)",
            oldMaxLength: 20);

        migrationBuilder.AlterColumn<string>(
            name: "Phone",
            table: "Employees",
            type: "nvarchar(11)",
            maxLength: 11,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "nvarchar(20)",
            oldMaxLength: 20);

        migrationBuilder.AlterColumn<string>(
            name: "Phone",
            table: "Companies",
            type: "nvarchar(11)",
            maxLength: 11,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "nvarchar(20)",
            oldMaxLength: 20);

        migrationBuilder.AlterColumn<string>(
            name: "Name",
            table: "Companies",
            type: "nvarchar(50)",
            maxLength: 50,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "nvarchar(100)",
            oldMaxLength: 100);

        migrationBuilder.AlterColumn<string>(
            name: "IssueDescription",
            table: "BusReports",
            type: "nvarchar(200)",
            maxLength: 200,
            nullable: true,
            oldClrType: typeof(string),
            oldType: "nvarchar(1000)",
            oldMaxLength: 1000,
            oldNullable: true);

        migrationBuilder.AlterColumn<string>(
            name: "Phone",
            table: "BusDrivers",
            type: "nvarchar(11)",
            maxLength: 11,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "nvarchar(20)",
            oldMaxLength: 20);

        migrationBuilder.CreateIndex(
            name: "IX_TruckTrips_TruckId",
            table: "TruckTrips",
            column: "TruckId");

        migrationBuilder.CreateIndex(
            name: "IX_BusTrips_BusId",
            table: "BusTrips",
            column: "BusId");

        migrationBuilder.AddForeignKey(
            name: "FK_Buses_Companies_CompanyId",
            table: "Buses",
            column: "CompanyId",
            principalTable: "Companies",
            principalColumn: "Id",
            onDelete: ReferentialAction.NoAction);

        migrationBuilder.AddForeignKey(
            name: "FK_Employees_Companies_CompanyId",
            table: "Employees",
            column: "CompanyId",
            principalTable: "Companies",
            principalColumn: "Id",
            onDelete: ReferentialAction.NoAction);

        migrationBuilder.AddForeignKey(
            name: "FK_Trucks_Companies_CompanyId",
            table: "Trucks",
            column: "CompanyId",
            principalTable: "Companies",
            principalColumn: "Id",
            onDelete: ReferentialAction.Cascade);
    }
}
