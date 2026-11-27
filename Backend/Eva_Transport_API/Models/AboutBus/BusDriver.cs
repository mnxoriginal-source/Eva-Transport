namespace Eva_Transport_API.Models.AboutBus
{
    public class BusDriver
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        /// <summary>Licence class / driver type.</summary>
        public string Type { get; set; } = string.Empty;
        public string LicenseNumber { get; set; } = string.Empty;
        public string Phone { get; set; } = string.Empty;
        public string? Email { get; set; }
        /// <summary>true = active.</summary>
        public bool Status { get; set; } = true;
        public int CompanyId { get; set; }
        public Company? company { get; set; }
        public ICollection<Bus>? buses { get; set; } = new List<Bus>();
        public ICollection<BusTrip>? trips { get; set; } = new List<BusTrip>();
    }
}
