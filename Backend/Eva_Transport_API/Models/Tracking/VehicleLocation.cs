using Eva_Transport_API.Models.AboutBus;
using Eva_Transport_API.Models.AboutTruck;
using Eva_Transport_API.Models.Identity;

namespace Eva_Transport_API.Models.Tracking
{
    /// <summary>
    /// One GPS fix reported by an authorised device. Serves as vehicle location history and,
    /// when a trip id is set, as trip location history.
    /// </summary>
    public class VehicleLocation
    {
        public long Id { get; set; }
        public VehicleType VehicleType { get; set; }
        public int? BusId { get; set; }
        public Bus? bus { get; set; }
        public int? TruckId { get; set; }
        public Truck? truck { get; set; }
        public int? BusTripId { get; set; }
        public BusTrip? busTrip { get; set; }
        public int? TruckTripId { get; set; }
        public TruckTrip? truckTrip { get; set; }

        public double Latitude { get; set; }
        public double Longitude { get; set; }
        public double? AccuracyMeters { get; set; }
        public double? SpeedKmh { get; set; }
        public double? Heading { get; set; }
        /// <summary>Time the device took the fix (UTC).</summary>
        public DateTime RecordedAt { get; set; }
        /// <summary>Time the server received it (UTC).</summary>
        public DateTime ReceivedAt { get; set; } = DateTime.UtcNow;

        public string ReportedByUserId { get; set; } = string.Empty;
        public ApplicationUser? reportedBy { get; set; }
    }
}
