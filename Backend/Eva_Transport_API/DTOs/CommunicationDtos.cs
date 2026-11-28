using System.ComponentModel.DataAnnotations;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;

namespace Eva_Transport_API.DTOs
{
    // ── Messaging ──
    public record ParticipantDto(string UserId, string FullName, string Role, DateTime? LastReadAt);

    public record ConversationDto(int Id, string? Title, bool IsGroup, int? CompanyId, DateTime CreatedAt, DateTime? LastMessageAt,
        IReadOnlyList<ParticipantDto> Participants, MessageDto? LastMessage, int UnreadCount);

    public record MessageDto(long Id, int ConversationId, string SenderUserId, string SenderName, string Content, DateTime SentAt);

    public class CreateConversationRequest
    {
        [Required, MinLength(1), MaxLength(50)] public List<string> ParticipantUserIds { get; set; } = new();
        [StringLength(150)] public string? Title { get; set; }
        /// <summary>Optional first message.</summary>
        [StringLength(2000)] public string? Message { get; set; }
    }

    public class SendMessageRequest
    {
        [Required, StringLength(2000, MinimumLength = 1)] public string Content { get; set; } = string.Empty;
    }

    public class MessageQuery
    {
        /// <summary>Return messages older than this id (for infinite scroll).</summary>
        public long? BeforeId { get; set; }
        [Range(1, 100)] public int Take { get; set; } = 50;
    }

    // ── Notifications ──
    public record NotificationDto(long Id, NotificationType Type, string Title, string Message, string? Link,
        string? EntityType, string? EntityId, bool IsRead, DateTime CreatedAt, DateTime? ReadAt,
        string? TextKey = null, IReadOnlyDictionary<string, string?>? TextArgs = null);

    public class NotificationQuery : PagedQuery
    {
        public bool? UnreadOnly { get; set; }
    }

    public class BroadcastRequest
    {
        [Required, StringLength(150, MinimumLength = 2)] public string Title { get; set; } = string.Empty;
        [Required, StringLength(1000, MinimumLength = 2)] public string Message { get; set; } = string.Empty;
        /// <summary>Admins: null = all companies. Supervisors: always own company.</summary>
        public int? CompanyId { get; set; }
        /// <summary>Optional role filter.</summary>
        [StringLength(20)] public string? Role { get; set; }
    }

    // ── Locations ──
    public class LocationUpdateRequest
    {
        [Required] public VehicleType? VehicleType { get; set; }
        [Range(1, int.MaxValue)] public int VehicleId { get; set; }
        [Range(-90, 90)] public double Latitude { get; set; }
        [Range(-180, 180)] public double Longitude { get; set; }
        [Range(0, 100000)] public double? AccuracyMeters { get; set; }
        [Range(0, 400)] public double? SpeedKmh { get; set; }
        [Range(0, 360)] public double? Heading { get; set; }
        /// <summary>Device timestamp (UTC). Defaults to server time.</summary>
        public DateTime? RecordedAt { get; set; }
    }

    public record VehicleLocationDto(VehicleType VehicleType, int VehicleId, string PlateNumber, int CompanyId,
        double Latitude, double Longitude, double? SpeedKmh, double? Heading, double? AccuracyMeters, DateTime RecordedAt,
        int? TripId, TripStatus? TripStatus);

    public record VehicleMapDto(VehicleType VehicleType, int VehicleId, string PlateNumber, bool IsActive, int CompanyId, string? CompanyName,
        double? Latitude, double? Longitude, double? SpeedKmh, DateTime? LastLocationAt, bool HasLocation,
        int? CurrentTripId, TripStatus? CurrentTripStatus, string? DriverName);

    public record LocationPointDto(double Latitude, double Longitude, double? SpeedKmh, DateTime RecordedAt);

    public record PickupPointDto(int EmployeeId, string Name, string PickupLocation, double Latitude, double Longitude, PickupStatus? PickupStatus);

    public record RouteDto(VehicleType VehicleType, int TripId, TripStatus Status, IReadOnlyList<GeoPoint> PlannedPath,
        IReadOnlyList<LocationPointDto> ActualPath, IReadOnlyList<PickupPointDto> Pickups);

    public record MapDataDto(IReadOnlyList<VehicleMapDto> Vehicles, IReadOnlyList<PickupPointDto> Pickups, IReadOnlyList<RouteDto> Routes,
        int VehiclesWithoutLocation);

    public class LocationHistoryQuery
    {
        public DateTime? From { get; set; }
        public DateTime? To { get; set; }
        public int? TripId { get; set; }
        [Range(1, 5000)] public int Take { get; set; } = 500;
    }

    // ── Geocoding ──
    public record GeocodeResultDto(string DisplayName, double Latitude, double Longitude);
}
