namespace Eva_Transport_API.Models.AboutTruck
{
    public class TruckDriver
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string Type { get; set; } = string.Empty;
        public string LicenseNumber { get; set; } = string.Empty;
        public string Phone { get; set; } = string.Empty;
        public string? Email { get; set; }
        public bool Status { get; set; } = true;
        public int CompanyId { get; set; }
        public Company? company { get; set; }
        public ICollection<Truck>? trucks { get; set; } = new List<Truck>();
        public ICollection<TruckTrip>? trips { get; set; } = new List<TruckTrip>();
    }
}
