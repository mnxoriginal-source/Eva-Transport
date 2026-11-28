using System.ComponentModel.DataAnnotations;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;

namespace Eva_Transport_API.DTOs
{
    public record GeoPoint(double Latitude, double Longitude, string? Name);

    public record TripEmployeeDto(int EmployeeId, string Name, string Phone, string PickupLocation,
        double? PickupLatitude, double? PickupLongitude, PickupStatus PickupStatus, int PickupOrder, DateTime? PickedUpAt, string? UserId);

    public record BusTripDto(int Id, DateTime TripDate, DateTime StartTime, DateTime EndTime, TripStatus Status, string? StatusNote,
        string? RouteName, GeoPoint? Start, GeoPoint? Destination, DateTime? ActualStartTime, DateTime? ActualEndTime,
        int BusId, string BusPlateNumber, int CompanyId, int? BusDriverId, string? BusDriverName, string? BusDriverUserId,
        int EmployeeCount, IReadOnlyList<TripEmployeeDto>? Employees, string? BusDriverPhone = null);

    public class BusTripRequest
    {
        [Required] public DateTime? StartTime { get; set; }
        [Required] public DateTime? EndTime { get; set; }
        [Range(1, int.MaxValue)] public int BusId { get; set; }
        public int? BusDriverId { get; set; }
        [StringLength(100)] public string? RouteName { get; set; }
        [StringLength(200)] public string? StartLocationName { get; set; }
        [Range(-90, 90)] public double? StartLatitude { get; set; }
        [Range(-180, 180)] public double? StartLongitude { get; set; }
        [StringLength(200)] public string? DestinationName { get; set; }
        [Range(-90, 90)] public double? DestinationLatitude { get; set; }
        [Range(-180, 180)] public double? DestinationLongitude { get; set; }
        /// <summary>Employees in pickup order.</summary>
        public List<int> EmployeeIds { get; set; } = new();
    }

    public record TruckTripDto(int Id, string Reference, DateTime TripDate, DateTime StartTime, DateTime EndTime, TripStatus Status, string? StatusNote,
        string? CargoDescription, GeoPoint? Origin, GeoPoint? Destination, DateTime? ActualStartTime, DateTime? ActualEndTime,
        int TruckId, string TruckPlateNumber, int CompanyId, int? TruckDriverId, string? TruckDriverName, string? TruckDriverUserId);

    public class TruckTripRequest
    {
        [Required] public DateTime? StartTime { get; set; }
        [Required] public DateTime? EndTime { get; set; }
        [Range(1, int.MaxValue)] public int TruckId { get; set; }
        public int? TruckDriverId { get; set; }
        [StringLength(500)] public string? CargoDescription { get; set; }
        [StringLength(200)] public string? OriginName { get; set; }
        [Range(-90, 90)] public double? OriginLatitude { get; set; }
        [Range(-180, 180)] public double? OriginLongitude { get; set; }
        [StringLength(200)] public string? DestinationName { get; set; }
        [Range(-90, 90)] public double? DestinationLatitude { get; set; }
        [Range(-180, 180)] public double? DestinationLongitude { get; set; }
    }

    public class TripStatusRequest
    {
        [Required] public TripStatus? Status { get; set; }
        [StringLength(300)] public string? Note { get; set; }
    }

    public class PickupStatusRequest
    {
        [Required] public PickupStatus? Status { get; set; }
    }

    public class TripQuery : PagedQuery
    {
        public int? CompanyId { get; set; }
        public int? VehicleId { get; set; }
        public int? DriverId { get; set; }
        public TripStatus? Status { get; set; }
        public DateTime? From { get; set; }
        public DateTime? To { get; set; }
    }

    /// <summary>ETA of one pickup stop. DistanceMeters/EtaSeconds are null when no number can be given.</summary>
    public record StopEtaDto(int EmployeeId, string Name, string PickupLocation, PickupStatus PickupStatus, int Order, double? DistanceMeters, int? EtaSeconds);

    /// <summary>
    /// Live ETA of a bus trip. Status: "Ok" (numbers shown), "WaitingForGps" (no fix or older than 2 minutes),
    /// "Stopped" (bus not moving) or "NotRunning" (trip not started / finished). Employees only get their own stop.
    /// </summary>
    public record TripEtaDto(int TripId, int BusId, string BusPlateNumber, TripStatus TripStatus, string Status, DateTime? LastFixAt, double? SpeedKmh,
        DateTime ComputedAt, int? NextStopEmployeeId, IReadOnlyList<StopEtaDto> Stops);
}
