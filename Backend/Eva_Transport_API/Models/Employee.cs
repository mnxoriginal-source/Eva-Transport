using Eva_Transport_API.Models.AboutBus;

namespace Eva_Transport_API.Models
{
    public class Employee
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string PickupLocation { get; set; } = string.Empty;
        public double? PickupLatitude { get; set; }
        public double? PickupLongitude { get; set; }
        public string Phone { get; set; } = string.Empty;
        public string? Email { get; set; }
        public string? Department { get; set; }
        public bool IsActive { get; set; } = true;
        public int CompanyId { get; set; }
        public Company? company { get; set; }
        public ICollection<BusTrip>? employeeBusTrips { get; set; } = new List<BusTrip>();
        public ICollection<BusTripEmployee>? tripAssignments { get; set; } = new List<BusTripEmployee>();
    }
}
