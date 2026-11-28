using System.ComponentModel.DataAnnotations;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;

namespace Eva_Transport_API.DTOs
{
    // ── Companies ──
    public record CompanyDto(int Id, string Name, string Address, string Phone, string? Email, bool IsActive, DateTime CreatedAt,
        int EmployeeCount, int BusCount, int TruckCount);

    public class CompanyRequest
    {
        [Required, StringLength(100, MinimumLength = 2)] public string Name { get; set; } = string.Empty;
        [Required, StringLength(200, MinimumLength = 2)] public string Address { get; set; } = string.Empty;
        [Required, Phone, StringLength(20)] public string Phone { get; set; } = string.Empty;
        [EmailAddress, StringLength(256)] public string? Email { get; set; }
        public bool IsActive { get; set; } = true;
    }

    public class CompanyQuery : PagedQuery
    {
        public bool? IsActive { get; set; }
    }

    // ── Employees ──
    public record EmployeeDto(int Id, string Name, string Phone, string? Email, string? Department, bool IsActive,
        string PickupLocation, double? PickupLatitude, double? PickupLongitude, int CompanyId, string? CompanyName, bool HasAccount, string? UserId);

    public class EmployeeRequest
    {
        [Required, StringLength(100, MinimumLength = 2)] public string Name { get; set; } = string.Empty;
        [Required, Phone, StringLength(20)] public string Phone { get; set; } = string.Empty;
        /// <summary>The login email. Required when adding an employee (every new employee gets a login).</summary>
        [EmailAddress, StringLength(256)] public string? Email { get; set; }
        /// <summary>Initial password – required when adding; ignored when editing (use reset-password).</summary>
        [StringLength(128)] public string? Password { get; set; }
        [StringLength(100)] public string? Department { get; set; }
        public bool IsActive { get; set; } = true;
        [Required, StringLength(300, MinimumLength = 2)] public string PickupLocation { get; set; } = string.Empty;
        [Range(-90, 90)] public double? PickupLatitude { get; set; }
        [Range(-180, 180)] public double? PickupLongitude { get; set; }
        /// <summary>Required for admins; ignored (own company) for supervisors.</summary>
        public int? CompanyId { get; set; }
    }

    public class EmployeeQuery : PagedQuery
    {
        public int? CompanyId { get; set; }
        public bool? IsActive { get; set; }
        [StringLength(100)] public string? Department { get; set; }
    }

    // ── Vehicles ──
    public record DriverRef(int Id, string Name, string Phone);

    public record VehicleDto(int Id, VehicleType VehicleType, string PlateNumber, int Capacity, bool IsActive, string? Model,
        int CompanyId, string? CompanyName, IReadOnlyList<DriverRef> Drivers,
        double? LastLatitude, double? LastLongitude, double? LastSpeedKmh, double? LastHeading, DateTime? LastLocationAt,
        TripStatus? CurrentTripStatus, int? CurrentTripId);

    public class VehicleRequest
    {
        [Required, StringLength(20, MinimumLength = 2)] public string PlateNumber { get; set; } = string.Empty;
        /// <summary>Seats for buses (1–200), kg for trucks (1–100000).</summary>
        [Range(1, 100000)] public int Capacity { get; set; }
        public bool IsActive { get; set; } = true;
        [StringLength(100)] public string? Model { get; set; }
        public int? CompanyId { get; set; }
        /// <summary>At most one driver (one driver per vehicle, one vehicle per driver).</summary>
        [MaxLength(1)] public List<int> DriverIds { get; set; } = new();
        /// <summary>Set after confirming that the driver may be moved from another vehicle / replace the current driver.</summary>
        public bool ReassignDriver { get; set; }
    }

    public class VehicleQuery : PagedQuery
    {
        public int? CompanyId { get; set; }
        public bool? IsActive { get; set; }
    }

    // ── Drivers ──
    public record DriverDto(int Id, string Name, string Type, string LicenseNumber, string Phone, string? Email, bool IsActive,
        int CompanyId, string? CompanyName, IReadOnlyList<VehicleRef> Vehicles, bool HasAccount, string? UserId);

    public record VehicleRef(int Id, string PlateNumber);

    public class DriverRequest
    {
        [Required, StringLength(100, MinimumLength = 2)] public string Name { get; set; } = string.Empty;
        [Required, StringLength(50, MinimumLength = 1)] public string Type { get; set; } = string.Empty;
        [Required, StringLength(100, MinimumLength = 3)] public string LicenseNumber { get; set; } = string.Empty;
        [Required, Phone, StringLength(20)] public string Phone { get; set; } = string.Empty;
        /// <summary>The login email. Required when adding a driver.</summary>
        [EmailAddress, StringLength(256)] public string? Email { get; set; }
        /// <summary>Initial password – required when adding; ignored when editing.</summary>
        [StringLength(128)] public string? Password { get; set; }
        public bool IsActive { get; set; } = true;
        public int? CompanyId { get; set; }
        /// <summary>The bus / truck this driver drives (one each).</summary>
        public int? VehicleId { get; set; }
        public bool ReassignVehicle { get; set; }
    }

    public class DriverQuery : PagedQuery
    {
        public int? CompanyId { get; set; }
        public bool? IsActive { get; set; }
    }

    // ── Maintenance requests ──
    public record MaintenanceDto(int Id, VehicleType VehicleType, int VehicleId, string PlateNumber, int CompanyId,
        string? IssueDescription, DateTime RequestDate, MaintenanceStatus Status, Priority Priority,
        string? ResolutionNotes, DateTime? CompletedAt, int? ReportId, string? CreatedByName);

    public class MaintenanceRequest
    {
        [Range(1, int.MaxValue)] public int VehicleId { get; set; }
        [Required, StringLength(1000, MinimumLength = 3)] public string IssueDescription { get; set; } = string.Empty;
        public Priority Priority { get; set; } = Priority.Medium;
    }

    public class MaintenanceUpdateRequest
    {
        [Required, StringLength(1000, MinimumLength = 3)] public string IssueDescription { get; set; } = string.Empty;
        public Priority Priority { get; set; } = Priority.Medium;
        public MaintenanceStatus Status { get; set; }
        [StringLength(1000)] public string? ResolutionNotes { get; set; }
    }

    public class MaintenanceQuery : PagedQuery
    {
        public int? CompanyId { get; set; }
        public int? VehicleId { get; set; }
        public MaintenanceStatus? Status { get; set; }
        public Priority? Priority { get; set; }
    }
}
