using Eva_Transport_API.Models.AboutBus;
using Eva_Transport_API.Models.AboutTruck;
using Eva_Transport_API.Models.Identity;

namespace Eva_Transport_API.Models
{
    public class Company
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string Address { get; set; } = string.Empty;
        public string Phone { get; set; } = string.Empty;
        public string? Email { get; set; }
        public bool IsActive { get; set; } = true;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public ICollection<Bus>? buses { get; set; } = new List<Bus>();
        public ICollection<Truck>? trucks { get; set; } = new List<Truck>();
        public ICollection<Employee>? employees { get; set; } = new List<Employee>();
        public ICollection<BusDriver>? busDrivers { get; set; } = new List<BusDriver>();
        public ICollection<TruckDriver>? truckDrivers { get; set; } = new List<TruckDriver>();
        public ICollection<ApplicationUser>? users { get; set; } = new List<ApplicationUser>();
    }
}
