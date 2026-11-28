using System.ComponentModel.DataAnnotations;
using Eva_Transport_API.Infrastructure;

namespace Eva_Transport_API.DTOs
{
    /// <summary>Row in the Users list.</summary>
    public record UserDto(
        string Id, string FullName, string Email, string Role, bool IsActive,
        int? CompanyId, string? CompanyName, int? EmployeeId, int? BusDriverId, int? TruckDriverId,
        string? PhoneNumber, DateTime CreatedAt, DateTime? LastLoginAt, bool MustChangePassword);

    /// <summary>
    /// One person = one login account + (for non-admins) their Employee / BusDriver / TruckDriver record.
    /// Used by Users → Create account, Employees → Add and Drivers → Add (they all go through the same service).
    /// </summary>
    public class AccountRequest
    {
        /// <summary>Admin, BusDriver, TruckDriver or Employee. Cannot be changed after creation.</summary>
        [Required, StringLength(20)] public string Role { get; set; } = string.Empty;
        [Required, StringLength(150, MinimumLength = 2)] public string FullName { get; set; } = string.Empty;
        /// <summary>The login.</summary>
        [Required, EmailAddress, StringLength(256)] public string Email { get; set; } = string.Empty;
        /// <summary>Required when creating; ignored when updating (use reset-password).</summary>
        [StringLength(128)] public string? Password { get; set; }
        [Phone, StringLength(20)] public string? PhoneNumber { get; set; }
        public int? CompanyId { get; set; }
        public bool IsActive { get; set; } = true;

        // Employee
        [StringLength(100)] public string? Department { get; set; }
        [StringLength(300)] public string? PickupLocation { get; set; }
        [Range(-90, 90)] public double? PickupLatitude { get; set; }
        [Range(-180, 180)] public double? PickupLongitude { get; set; }

        // Bus / truck driver
        [StringLength(50)] public string? LicenseType { get; set; }
        [StringLength(100)] public string? LicenseNumber { get; set; }
        /// <summary>The bus (BusDriver) or truck (TruckDriver) this driver drives. One vehicle per driver, one driver per vehicle.</summary>
        public int? VehicleId { get; set; }
        /// <summary>Set after the user confirmed "This vehicle is assigned to X. Move it to this driver?".</summary>
        public bool ReassignVehicle { get; set; }
    }

    /// <summary>Full account details (login + linked record) for the edit form and the read-only profile.</summary>
    public record AccountDto(
        string Id, string FullName, string Email, string Role, bool IsActive, bool MustChangePassword,
        int? CompanyId, string? CompanyName, string? PhoneNumber, DateTime CreatedAt, DateTime? LastLoginAt,
        int? EmployeeId, string? Department, string? PickupLocation, double? PickupLatitude, double? PickupLongitude,
        int? BusDriverId, int? TruckDriverId, string? LicenseType, string? LicenseNumber,
        int? VehicleId, string? VehiclePlateNumber);

    public class AdminResetPasswordRequest
    {
        [Required, StringLength(128, MinimumLength = 8)] public string NewPassword { get; set; } = string.Empty;
    }

    /// <summary>Gives an existing employee/driver record (created before logins were mandatory) a login.</summary>
    public class CreateLoginRequest
    {
        [Required, EmailAddress, StringLength(256)] public string Email { get; set; } = string.Empty;
        [Required, StringLength(128, MinimumLength = 8)] public string Password { get; set; } = string.Empty;
    }

    public class UserQuery : PagedQuery
    {
        public int? CompanyId { get; set; }
        [StringLength(20)] public string? Role { get; set; }
        public bool? IsActive { get; set; }
    }

    public record ContactDto(string Id, string FullName, string Role, int? CompanyId, string? CompanyName);
}
