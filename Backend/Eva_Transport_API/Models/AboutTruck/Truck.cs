namespace Eva_Transport_API.Models.AboutTruck
{
    public class Truck
    {
        public int Id { get; set; }
        public string PlateNumber { get; set; } = string.Empty;
        /// <summary>Load capacity (kg).</summary>
        public int Capacity { get; set; }
        /// <summary>true = active / in service.</summary>
        public bool Status { get; set; } = true;
        public string? Model { get; set; }
        public int CompanyId { get; set; }
        public Company? company { get; set; }

        public double? LastLatitude { get; set; }
        public double? LastLongitude { get; set; }
        public double? LastSpeedKmh { get; set; }
        public double? LastHeading { get; set; }
        public DateTime? LastLocationAt { get; set; }

        public ICollection<TruckDriver>? truckDrivers { get; set; } = new List<TruckDriver>();
        public ICollection<TruckMaintenanceRequest>? reports { get; set; } = new List<TruckMaintenanceRequest>();
        public ICollection<TruckTrip>? trucktrips { get; set; } = new List<TruckTrip>();
    }
}
