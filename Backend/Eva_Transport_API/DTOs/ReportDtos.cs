using System.ComponentModel.DataAnnotations;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;

namespace Eva_Transport_API.DTOs
{
    public record ReportDto(int Id, ReportType Type, string Title, string Description, Priority Priority, ReportStatus Status,
        int CompanyId, string? CompanyName, int? BusId, string? BusPlateNumber, int? TruckId, string? TruckPlateNumber,
        int? BusTripId, int? TruckTripId, double? Latitude, double? Longitude,
        string CreatedByUserId, string? CreatedByName, string? AssignedToUserId, string? AssignedToName,
        string? ResolutionDetails, DateTime CreatedAt, DateTime? UpdatedAt, DateTime? ResolvedAt, DateTime? ClosedAt, int AttachmentCount);

    public record ReportDetailDto(ReportDto Report, IReadOnlyList<ReportHistoryDto> History, IReadOnlyList<AttachmentDto> Attachments);

    public record ReportHistoryDto(long Id, string Action, ReportStatus? FromStatus, ReportStatus? ToStatus, string? Note, string ChangedByName, DateTime CreatedAt);

    public record AttachmentDto(int Id, string FileName, string ContentType, long SizeBytes, string UploadedByName, DateTime CreatedAt);

    public class CreateReportRequest
    {
        [Required] public ReportType? Type { get; set; }
        [Required, StringLength(150, MinimumLength = 3)] public string Title { get; set; } = string.Empty;
        [Required, StringLength(4000, MinimumLength = 5)] public string Description { get; set; } = string.Empty;
        public Priority Priority { get; set; } = Priority.Medium;
        /// <summary>Admins must provide it; ignored for everyone else (own company).</summary>
        public int? CompanyId { get; set; }
        public int? BusId { get; set; }
        public int? TruckId { get; set; }
        public int? BusTripId { get; set; }
        public int? TruckTripId { get; set; }
        [Range(-90, 90)] public double? Latitude { get; set; }
        [Range(-180, 180)] public double? Longitude { get; set; }
    }

    public class UpdateReportRequest
    {
        [Required, StringLength(150, MinimumLength = 3)] public string Title { get; set; } = string.Empty;
        [Required, StringLength(4000, MinimumLength = 5)] public string Description { get; set; } = string.Empty;
        public Priority Priority { get; set; } = Priority.Medium;
    }

    public class AssignReportRequest
    {
        [Required, StringLength(450)] public string AssignedToUserId { get; set; } = string.Empty;
        [StringLength(2000)] public string? Note { get; set; }
    }

    public class ReportStatusRequest
    {
        [Required] public ReportStatus? Status { get; set; }
        [StringLength(2000)] public string? Note { get; set; }
        /// <summary>Required when resolving.</summary>
        [StringLength(4000)] public string? ResolutionDetails { get; set; }
    }

    public class ReportCommentRequest
    {
        [Required, StringLength(2000, MinimumLength = 1)] public string Note { get; set; } = string.Empty;
    }

    public class ReportQuery : PagedQuery
    {
        public int? CompanyId { get; set; }
        public ReportType? Type { get; set; }
        public ReportStatus? Status { get; set; }
        public Priority? Priority { get; set; }
        public int? BusId { get; set; }
        public int? TruckId { get; set; }
        public bool? AssignedToMe { get; set; }
        public bool? CreatedByMe { get; set; }
        public DateTime? From { get; set; }
        public DateTime? To { get; set; }
    }

    public record ReportStatsDto(int Total, int Open, int InProgress, int Resolved, int Closed,
        IReadOnlyDictionary<string, int> ByStatus, IReadOnlyDictionary<string, int> ByType, IReadOnlyDictionary<string, int> ByPriority,
        double? AverageResolutionHours);
}
