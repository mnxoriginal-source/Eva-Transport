namespace Eva_Transport_API.Models.AboutBus
{
    public class BusTrip
    {
        public int Id { get; set; }
        public DateTime TripDate { get; set; }
        /// <summary>Scheduled start.</summary>
        public DateTime StartTime { get; set; }
        /// <summary>Scheduled end.</summary>
        public DateTime EndTime { get; set; }
        /// <summary>true = not cancelled. Kept in sync with <see cref="TripStatus"/>.</summary>
        public bool Status { get; set; } = true;
        public TripStatus TripStatus { get; set; } = TripStatus.Scheduled;
        public string? RouteName { get; set; }
        public string? StartLocationName { get; set; }
        public double? StartLatitude { get; set; }
        public double? StartLongitude { get; set; }
        public string? DestinationName { get; set; }
        public double? DestinationLatitude { get; set; }
        public double? DestinationLongitude { get; set; }
        public DateTime? ActualStartTime { get; set; }
        public DateTime? ActualEndTime { get; set; }
        public string? StatusNote { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public int BusId { get; set; }
        public Bus? bus { get; set; }
        public int? BusDriverId { get; set; }
        public BusDriver? busDriver { get; set; }
        public ICollection<Employee>? employees { get; set; } = new List<Employee>();
        public ICollection<BusTripEmployee>? tripEmployees { get; set; } = new List<BusTripEmployee>();
    }

    /// <summary>Explicit join entity mapped onto the existing BusTripEmployee table.</summary>
    public class BusTripEmployee
    {
        public int BusTripId { get; set; }
        public BusTrip? busTrip { get; set; }
        public int EmployeeId { get; set; }
        public Employee? employee { get; set; }
        public PickupStatus PickupStatus { get; set; } = PickupStatus.Waiting;
        public int PickupOrder { get; set; }
        public DateTime? PickedUpAt { get; set; }
    }
}
