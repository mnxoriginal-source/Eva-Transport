using Eva_Transport_API.Models.Identity;
using Eva_Transport_API.Models.Reports;

namespace Eva_Transport_API.Models.AboutTruck
{
    public class TruckMaintenanceRequest
    {
        public int Id { get; set; }
        public string? IssueDescription { get; set; }
        public DateTime RequestDate { get; set; }
        /// <summary>true = open (Pending or InProgress).</summary>
        public bool Status { get; set; } = true;
        public MaintenanceStatus MaintenanceStatus { get; set; } = MaintenanceStatus.Pending;
        public Priority Priority { get; set; } = Priority.Medium;
        public string? ResolutionNotes { get; set; }
        public DateTime? CompletedAt { get; set; }
        public int TruckId { get; set; }
        public Truck? truck { get; set; }
        public int? ReportId { get; set; }
        public Report? report { get; set; }
        public string? CreatedByUserId { get; set; }
        public ApplicationUser? createdBy { get; set; }
    }
}
