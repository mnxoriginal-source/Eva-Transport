namespace Eva_Transport_API.Models.AboutTruck
{
    public class TruckTrip
    {
        public int Id { get; set; }
        public DateTime TripDate { get; set; }
        public DateTime StartTime { get; set; }
        public DateTime EndTime { get; set; }
        /// <summary>true = not cancelled.</summary>
        public bool Status { get; set; } = true;
        public TripStatus TripStatus { get; set; } = TripStatus.Scheduled;
        public string? CargoDescription { get; set; }
        public string? OriginName { get; set; }
        public double? OriginLatitude { get; set; }
        public double? OriginLongitude { get; set; }
        public string? DestinationName { get; set; }
        public double? DestinationLatitude { get; set; }
        public double? DestinationLongitude { get; set; }
        public DateTime? ActualStartTime { get; set; }
        public DateTime? ActualEndTime { get; set; }
        public string? StatusNote { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public int TruckId { get; set; }
        public Truck? truck { get; set; }
        public int? TruckDriverId { get; set; }
        public TruckDriver? truckDriver { get; set; }
    }
}
