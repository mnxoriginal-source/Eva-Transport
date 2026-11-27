namespace Eva_Transport_API.Models.AboutBus
{
    public class Bus
    {
        public int Id { get; set; }
        public string PlateNumber { get; set; } = string.Empty;
        public int Capacity { get; set; }
        /// <summary>true = active / in service.</summary>
        public bool Status { get; set; } = true;
        public string? Model { get; set; }
        public int CompanyId { get; set; }
        public Company? company { get; set; }

        // Last known GPS position (denormalised from VehicleLocations for fast map queries)
        public double? LastLatitude { get; set; }
        public double? LastLongitude { get; set; }
        public double? LastSpeedKmh { get; set; }
        public double? LastHeading { get; set; }
        public DateTime? LastLocationAt { get; set; }

        public ICollection<BusDriver>? busDrivers { get; set; } = new List<BusDriver>();
        public ICollection<BusMaintenanceRequest>? reports { get; set; } = new List<BusMaintenanceRequest>();
        public ICollection<BusTrip>? busTrips { get; set; } = new List<BusTrip>();
    }
}
