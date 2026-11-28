using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Microsoft.EntityFrameworkCore;

namespace Eva_Transport_API.Services
{
    /// <summary>
    /// Pure ETA maths (unit tested). The planned path of a bus trip is the straight line through its pickup points in
    /// pickup order, so the remaining distance to a stop = bus → first waiting stop → … → that stop.
    /// Speed = average over the bus's recent GPS fixes.
    /// </summary>
    public static class EtaCalculator
    {
        /// <summary>No number when the newest fix is older than this.</summary>
        public static readonly TimeSpan MaxFixAge = TimeSpan.FromMinutes(2);
        /// <summary>Fixes used for the average speed (newest first, within this window).</summary>
        public static readonly TimeSpan SpeedWindow = TimeSpan.FromMinutes(3);
        /// <summary>Below this the bus counts as stopped (no number).</summary>
        public const double StoppedKmh = 3;
        public const double ApproachMeters = 1000;
        public const double ArrivedMeters = 150;

        public readonly record struct Fix(double Lat, double Lng, double? SpeedKmh, DateTime At);

        public static double Haversine(double lat1, double lng1, double lat2, double lng2)
        {
            const double R = 6371000;
            static double Rad(double d) => d * Math.PI / 180;
            var dLat = Rad(lat2 - lat1); var dLng = Rad(lng2 - lng1);
            var h = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) + Math.Cos(Rad(lat1)) * Math.Cos(Rad(lat2)) * Math.Sin(dLng / 2) * Math.Sin(dLng / 2);
            return 2 * R * Math.Asin(Math.Min(1, Math.Sqrt(h)));
        }

        /// <summary>Average speed (km/h) from the fixes of the last few minutes: distance travelled ÷ time, or the reported speeds when the fixes are too close in time.</summary>
        public static double? AverageSpeedKmh(IReadOnlyList<Fix> newestFirst)
        {
            if (newestFirst.Count == 0) return null;
            var recent = newestFirst.Where(f => newestFirst[0].At - f.At <= SpeedWindow).OrderBy(f => f.At).ToList();
            var span = (recent[^1].At - recent[0].At).TotalSeconds;
            if (recent.Count >= 2 && span >= 20)
            {
                double meters = 0;
                for (var i = 1; i < recent.Count; i++) meters += Haversine(recent[i - 1].Lat, recent[i - 1].Lng, recent[i].Lat, recent[i].Lng);
                return meters / span * 3.6;
            }
            var reported = recent.Where(f => f.SpeedKmh is >= 0).Select(f => f.SpeedKmh!.Value).ToList();
            return reported.Count > 0 ? reported.Average() : null;
        }

        /// <summary>Remaining distance (m) from the bus to each stop, travelling through the stops in order.</summary>
        public static double[] RemainingMeters(double busLat, double busLng, IReadOnlyList<(double Lat, double Lng)> waitingStopsInOrder)
        {
            var result = new double[waitingStopsInOrder.Count];
            double acc = 0, lat = busLat, lng = busLng;
            for (var i = 0; i < waitingStopsInOrder.Count; i++)
            {
                acc += Haversine(lat, lng, waitingStopsInOrder[i].Lat, waitingStopsInOrder[i].Lng);
                result[i] = acc;
                (lat, lng) = waitingStopsInOrder[i];
            }
            return result;
        }

        /// <summary>"Ok" (numbers can be shown), "WaitingForGps" (no fix, or older than 2 minutes) or "Stopped".</summary>
        public static string Status(Fix? newest, double? speedKmh, DateTime now) =>
            newest is null || now - newest.Value.At > MaxFixAge ? "WaitingForGps"
            : speedKmh is null || speedKmh < StoppedKmh ? "Stopped"
            : "Ok";

        public static int EtaSeconds(double meters, double speedKmh) => (int)Math.Round(meters / (speedKmh / 3.6));
    }

    public interface IEtaService
    {
        Task<TripEtaDto> GetAsync(int busTripId, CancellationToken ct = default);
        /// <summary>After a GPS fix: tells employees once when the bus is ~1 km away and once when it arrives.</summary>
        Task NotifyApproachAsync(int busTripId, CancellationToken ct = default);
    }

    public sealed class EtaService(AppDbContext db, ICurrentUser me, INotificationService notifications) : IEtaService
    {
        private sealed record TripData(int Id, TripStatus Status, int BusId, string Plate, int CompanyId, int? DriverId, List<StopData> Stops);
        private sealed record StopData(int EmployeeId, string Name, string PickupLocation, double? Lat, double? Lng, PickupStatus Status, int Order);

        private async Task<TripData?> LoadAsync(int id, CancellationToken ct) => await db.BusTrips.AsNoTracking().Where(t => t.Id == id)
            .Select(t => new TripData(t.Id, t.TripStatus, t.BusId, t.bus!.PlateNumber, t.bus.CompanyId, t.BusDriverId,
                t.tripEmployees!.OrderBy(a => a.PickupOrder).Select(a => new StopData(a.EmployeeId, a.employee!.Name, a.employee.PickupLocation,
                    a.employee.PickupLatitude, a.employee.PickupLongitude, a.PickupStatus, a.PickupOrder)).ToList()))
            .FirstOrDefaultAsync(ct);

        private async Task<List<EtaCalculator.Fix>> RecentFixesAsync(TripData t, CancellationToken ct)
        {
            var since = DateTime.UtcNow - TimeSpan.FromMinutes(15);
            return (await db.VehicleLocations.AsNoTracking()
                .Where(l => l.BusId == t.BusId && l.RecordedAt >= since)
                .OrderByDescending(l => l.RecordedAt).Take(8)
                .Select(l => new { l.Latitude, l.Longitude, l.SpeedKmh, l.RecordedAt }).ToListAsync(ct))
                .Select(l => new EtaCalculator.Fix(l.Latitude, l.Longitude, l.SpeedKmh, DateTime.SpecifyKind(l.RecordedAt, DateTimeKind.Utc))).ToList();
        }

        private static (string Status, double? Speed, EtaCalculator.Fix? Newest, Dictionary<int, double> Remaining) Compute(TripData t, List<EtaCalculator.Fix> fixes, DateTime now)
        {
            var newest = fixes.Count > 0 ? fixes[0] : (EtaCalculator.Fix?)null;
            var speed = EtaCalculator.AverageSpeedKmh(fixes);
            var waiting = t.Stops.Where(s => s.Status == PickupStatus.Waiting && s.Lat is not null && s.Lng is not null).ToList();
            var remaining = new Dictionary<int, double>();
            if (newest is { } n)
            {
                var meters = EtaCalculator.RemainingMeters(n.Lat, n.Lng, waiting.Select(s => (s.Lat!.Value, s.Lng!.Value)).ToList());
                for (var i = 0; i < waiting.Count; i++) remaining[waiting[i].EmployeeId] = meters[i];
            }
            return (EtaCalculator.Status(newest, speed, now), speed, newest, remaining);
        }

        public async Task<TripEtaDto> GetAsync(int busTripId, CancellationToken ct = default)
        {
            var t = await LoadAsync(busTripId, ct) ?? throw new NotFoundException("Trip not found.");
            var isDriver = me.BusDriverId.HasValue && t.DriverId == me.BusDriverId;
            var isPassenger = me.EmployeeId is { } emp && t.Stops.Any(s => s.EmployeeId == emp);
            if (!isDriver && !isPassenger) { if (!me.IsManager) throw new ForbiddenException(); me.EnsureCompany(t.CompanyId); }

            var now = DateTime.UtcNow;
            var running = TripRules.Running.Contains(t.Status);
            var (status, speed, newest, remaining) = running ? Compute(t, await RecentFixesAsync(t, ct), now) : ("NotRunning", null, null, new Dictionary<int, double>());
            var showNumbers = status == "Ok";
            var stops = t.Stops
                .Where(s => isDriver || me.IsManager || s.EmployeeId == me.EmployeeId) // employees only see their own stop
                .Select(s =>
                {
                    double? dist = remaining.TryGetValue(s.EmployeeId, out var m) ? Math.Round(m) : null;
                    int? eta = showNumbers && dist is not null ? EtaCalculator.EtaSeconds(dist.Value, speed!.Value) : null;
                    return new StopEtaDto(s.EmployeeId, s.Name, s.PickupLocation, s.Status, s.Order, dist, eta);
                }).ToList();
            var next = t.Stops.Where(s => s.Status == PickupStatus.Waiting && remaining.ContainsKey(s.EmployeeId)).Select(s => (int?)s.EmployeeId).FirstOrDefault();
            return new TripEtaDto(t.Id, t.BusId, t.Plate, t.Status, status, newest?.At, speed is null ? null : Math.Round(speed.Value, 1), now, next, stops);
        }

        public async Task NotifyApproachAsync(int busTripId, CancellationToken ct = default)
        {
            var t = await LoadAsync(busTripId, ct);
            if (t is null || !TripRules.Running.Contains(t.Status)) return;
            var fixes = await RecentFixesAsync(t, ct);
            if (fixes.Count == 0) return;
            var (status, speed, newest, remaining) = Compute(t, fixes, DateTime.UtcNow);
            if (newest is null || status == "WaitingForGps") return;

            var key = t.Id.ToString();
            foreach (var s in t.Stops.Where(s => s.Status == PickupStatus.Waiting && remaining.ContainsKey(s.EmployeeId)))
            {
                var userId = await db.Users.Where(u => u.EmployeeId == s.EmployeeId).Select(u => u.Id).FirstOrDefaultAsync(ct);
                if (userId is null) continue;
                var straight = EtaCalculator.Haversine(newest.Value.Lat, newest.Value.Lng, s.Lat!.Value, s.Lng!.Value);
                var sent = await db.Notifications.Where(n => n.UserId == userId && n.EntityType == "BusTrip" && n.EntityId == key && (n.TextKey == "busApproaching" || n.TextKey == "busArrived"))
                    .Select(n => n.TextKey).ToListAsync(ct);
                if (straight <= EtaCalculator.ArrivedMeters)
                {
                    if (!sent.Contains("busArrived"))
                        await notifications.NotifyAsync([userId], NotificationType.Trip, "Your bus has arrived", $"Bus {t.Plate} is at your pickup point ({s.PickupLocation}).",
                            "/trips/bus/" + t.Id, "BusTrip", key, ct, NotificationText.Of("busArrived", ("plate", t.Plate), ("stop", s.PickupLocation)));
                }
                else if (remaining[s.EmployeeId] <= EtaCalculator.ApproachMeters && !sent.Contains("busApproaching") && !sent.Contains("busArrived"))
                {
                    var minutes = status == "Ok" ? Math.Max(1, (int)Math.Ceiling(EtaCalculator.EtaSeconds(remaining[s.EmployeeId], speed!.Value) / 60.0)) : (int?)null;
                    await notifications.NotifyAsync([userId], NotificationType.Trip, "Your bus is about 1 km away",
                        $"Bus {t.Plate} is about 1 km from your pickup point ({s.PickupLocation})" + (minutes is null ? "." : $", about {minutes} min."),
                        "/trips/bus/" + t.Id, "BusTrip", key, ct, NotificationText.Of("busApproaching", ("plate", t.Plate), ("stop", s.PickupLocation), ("minutes", minutes)));
                }
            }
        }
    }
}
