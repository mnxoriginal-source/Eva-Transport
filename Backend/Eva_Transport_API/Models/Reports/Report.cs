using Eva_Transport_API.Models.AboutBus;
using Eva_Transport_API.Models.AboutTruck;
using Eva_Transport_API.Models.Identity;

namespace Eva_Transport_API.Models.Reports
{
    public class Report
    {
        public int Id { get; set; }
        public ReportType Type { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public Priority Priority { get; set; } = Priority.Medium;
        public ReportStatus Status { get; set; } = ReportStatus.Open;

        public int CompanyId { get; set; }
        public Company? company { get; set; }
        public int? BusId { get; set; }
        public Bus? bus { get; set; }
        public int? TruckId { get; set; }
        public Truck? truck { get; set; }
        public int? BusTripId { get; set; }
        public BusTrip? busTrip { get; set; }
        public int? TruckTripId { get; set; }
        public TruckTrip? truckTrip { get; set; }

        public double? Latitude { get; set; }
        public double? Longitude { get; set; }

        public string CreatedByUserId { get; set; } = string.Empty;
        public ApplicationUser? createdBy { get; set; }
        public string? AssignedToUserId { get; set; }
        public ApplicationUser? assignedTo { get; set; }

        public string? ResolutionDetails { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }
        public DateTime? ResolvedAt { get; set; }
        public DateTime? ClosedAt { get; set; }

        public ICollection<ReportHistory> history { get; set; } = new List<ReportHistory>();
        public ICollection<Attachment> attachments { get; set; } = new List<Attachment>();
    }

    public class ReportHistory
    {
        public long Id { get; set; }
        public int ReportId { get; set; }
        public Report? report { get; set; }
        public string ChangedByUserId { get; set; } = string.Empty;
        public ApplicationUser? changedBy { get; set; }
        public string Action { get; set; } = string.Empty;
        public ReportStatus? FromStatus { get; set; }
        public ReportStatus? ToStatus { get; set; }
        public string? Note { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    public class Attachment
    {
        public int Id { get; set; }
        public int ReportId { get; set; }
        public Report? report { get; set; }
        public string OriginalFileName { get; set; } = string.Empty;
        /// <summary>Random server-side name (GUID + extension). Never derived from user input.</summary>
        public string StoredFileName { get; set; } = string.Empty;
        public string ContentType { get; set; } = string.Empty;
        public long SizeBytes { get; set; }
        public string UploadedByUserId { get; set; } = string.Empty;
        public ApplicationUser? uploadedBy { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
