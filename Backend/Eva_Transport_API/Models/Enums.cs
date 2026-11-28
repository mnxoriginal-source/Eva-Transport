namespace Eva_Transport_API.Models
{
    public static class Roles
    {
        public const string Admin = "Admin";
        public const string Supervisor = "Supervisor";
        public const string BusDriver = "BusDriver";
        public const string TruckDriver = "TruckDriver";
        public const string Employee = "Employee";

        public static readonly string[] All = [Admin, Supervisor, BusDriver, TruckDriver, Employee];

        /// <summary>Roles that can be given to accounts. Supervisor was merged into Admin by the owner (2026-11-28);
        /// the role and its company-scoped permissions remain only for legacy accounts (none exist).</summary>
        public static readonly string[] Assignable = [Admin, BusDriver, TruckDriver, Employee];
        public const string AdminOrSupervisor = Admin + "," + Supervisor;
        public const string Drivers = BusDriver + "," + TruckDriver;
    }

    public enum TripStatus { Scheduled = 0, InProgress = 1, Delayed = 2, Completed = 3, Cancelled = 4 }

    public enum PickupStatus { Waiting = 0, PickedUp = 1, Absent = 2, DroppedOff = 3 }

    public enum MaintenanceStatus { Pending = 0, InProgress = 1, Completed = 2, Rejected = 3 }

    public enum Priority { Low = 0, Medium = 1, High = 2, Critical = 3 }

    public enum ReportType
    {
        BusMaintenance = 0,
        TruckMaintenance = 1,
        VehicleBreakdown = 2,
        Accident = 3,
        Incident = 4,
        Operational = 5,
        EmployeeRequest = 6
    }

    public enum ReportStatus { Open = 0, UnderReview = 1, Assigned = 2, InProgress = 3, Resolved = 4, Closed = 5, Rejected = 6 }

    public enum VehicleType { Bus = 1, Truck = 2 }

    public enum NotificationType { Assignment = 0, Report = 1, ReportUpdate = 2, Trip = 3, Vehicle = 4, Message = 5, Account = 6, System = 7 }
}
