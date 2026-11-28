using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Eva_Transport_API.Services
{
    public interface IDashboardService
    {
        Task<ManagerDashboardDto> ManagerAsync(int? companyId, CancellationToken ct = default);
        Task<BusDriverDashboardDto> BusDriverAsync(CancellationToken ct = default);
        Task<TruckDriverDashboardDto> TruckDriverAsync(CancellationToken ct = default);
        Task<EmployeeDashboardDto> EmployeeAsync(CancellationToken ct = default);
        Task<SystemStatusDto> SystemStatusAsync(CancellationToken ct = default);
        DatabaseInfoDto DatabaseInfo();
    }

    public sealed class DashboardService(AppDbContext db, ICurrentUser me, IHostEnvironment env, BusinessClock clock,
        IOptions<EmailOptions> email, IOptions<BootstrapOptions> bootstrap, IOptions<GeocodingOptions> geo) : IDashboardService
    {
        /// <summary>Grace period before a completed trip counts as late.</summary>
        private static readonly TimeSpan OnTimeGrace = TimeSpan.FromMinutes(10);

        public async Task<ManagerDashboardDto> ManagerAsync(int? companyId, CancellationToken ct = default)
        {
            var scope = me.ScopeCompany(companyId);
            // Business days are local (App:TimeZone, default Africa/Cairo), not UTC days.
            var (todayStart, todayEnd) = clock.Day();
            var monthAgo = clock.Day(-30).StartUtc;

            var employees = db.Employees.AsNoTracking().Where(e => scope == null || e.CompanyId == scope);
            var buses = db.Buses.AsNoTracking().Where(b => scope == null || b.CompanyId == scope);
            var trucks = db.Trucks.AsNoTracking().Where(b => scope == null || b.CompanyId == scope);
            var busTrips = db.BusTrips.AsNoTracking().Where(t => scope == null || t.bus!.CompanyId == scope);
            var truckTrips = db.TruckTrips.AsNoTracking().Where(t => scope == null || t.truck!.CompanyId == scope);
            var openReportStatuses = new[] { ReportStatus.Open, ReportStatus.UnderReview, ReportStatus.Assigned, ReportStatus.InProgress };

            var trips = await busTrips.Where(t => t.StartTime >= monthAgo && t.TripStatus != TripStatus.Cancelled)
                .Select(t => new { t.StartTime, t.EndTime, t.ActualStartTime, t.ActualEndTime, t.TripStatus })
                .Concat(truckTrips.Where(t => t.StartTime >= monthAgo && t.TripStatus != TripStatus.Cancelled)
                    .Select(t => new { t.StartTime, t.EndTime, t.ActualStartTime, t.ActualEndTime, t.TripStatus }))
                .ToListAsync(ct);

            var completed = trips.Where(t => t.TripStatus == TripStatus.Completed && t.ActualEndTime != null).ToList();
            double? onTime = completed.Count == 0 ? null : Math.Round(100.0 * completed.Count(t => t.ActualEndTime <= t.EndTime + OnTimeGrace) / completed.Count, 1);
            var durations = completed.Where(t => t.ActualStartTime != null).Select(t => (t.ActualEndTime!.Value - t.ActualStartTime!.Value).TotalMinutes).Where(m => m >= 0).ToList();
            double? avg = durations.Count == 0 ? null : Math.Round(durations.Average(), 0);

            var days = Enumerable.Range(-6, 7).Select(offset => clock.Day(offset)).Select(w =>
            {
                var dayTrips = trips.Where(t => t.StartTime >= w.StartUtc && t.StartTime < w.EndUtc).ToList();
                var done = dayTrips.Where(t => t.TripStatus == TripStatus.Completed && t.ActualEndTime != null).ToList();
                return new DailyTripStat(clock.LocalDate(w.StartUtc), dayTrips.Count, done.Count, done.Count(t => t.ActualEndTime <= t.EndTime + OnTimeGrace));
            }).ToList();

            var userQuery = db.Users.AsNoTracking().Where(u => scope == null || u.CompanyId == scope);

            return new ManagerDashboardDto(
                TotalEmployees: await employees.CountAsync(ct),
                ActiveEmployees: await employees.CountAsync(e => e.IsActive, ct),
                ActiveBuses: await buses.CountAsync(b => b.Status, ct),
                TotalBuses: await buses.CountAsync(ct),
                ActiveTrucks: await trucks.CountAsync(b => b.Status, ct),
                TotalTrucks: await trucks.CountAsync(ct),
                BusDrivers: await db.BusDrivers.CountAsync(d => scope == null || d.CompanyId == scope, ct),
                TruckDrivers: await db.TruckDrivers.CountAsync(d => scope == null || d.CompanyId == scope, ct),
                OpenReports: await db.Reports.CountAsync(r => (scope == null || r.CompanyId == scope) && openReportStatuses.Contains(r.Status), ct),
                OpenMaintenance: await db.BusReports.CountAsync(m => m.Status && (scope == null || m.bus!.CompanyId == scope), ct)
                    + await db.TruckReports.CountAsync(m => m.Status && (scope == null || m.truck!.CompanyId == scope), ct),
                TripsToday: trips.Count(t => t.StartTime >= todayStart && t.StartTime < todayEnd),
                TripsInProgress: await busTrips.CountAsync(t => TripRules.Running.Contains(t.TripStatus), ct) + await truckTrips.CountAsync(t => TripRules.Running.Contains(t.TripStatus), ct),
                TotalUsers: await userQuery.CountAsync(ct),
                Companies: scope == null ? await db.Companies.CountAsync(ct) : 1,
                OnTimeRatePercent: onTime,
                AverageTripMinutes: avg,
                Last7Days: days,
                VehiclesReportingLocation: await buses.CountAsync(b => b.LastLocationAt != null, ct) + await trucks.CountAsync(b => b.LastLocationAt != null, ct));
        }

        public async Task<BusDriverDashboardDto> BusDriverAsync(CancellationToken ct = default)
        {
            var driverId = me.BusDriverId ?? throw new ForbiddenException("Your account is not linked to a bus driver record.");
            var driver = await DriverService.ProjectBus(db.BusDrivers.AsNoTracking().Where(d => d.Id == driverId), db).FirstOrDefaultAsync(ct);
            var busList = await VehicleService.ProjectBuses(db.Buses.AsNoTracking().Where(b => b.busDrivers!.Any(d => d.Id == driverId))).ToListAsync(ct);
            var mine = db.BusTrips.AsNoTracking().Where(t => t.BusDriverId == driverId);
            var now = DateTime.UtcNow;
            var current = await mine.Where(t => TripRules.Running.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(BusTripService.ToDto(db, true)).FirstOrDefaultAsync(ct)
                ?? await mine.Where(t => t.TripStatus == TripStatus.Scheduled && t.EndTime >= now).OrderBy(t => t.StartTime).Select(BusTripService.ToDto(db, true)).FirstOrDefaultAsync(ct);
            var upcoming = await mine.Where(t => t.TripStatus == TripStatus.Scheduled && t.EndTime >= now && (current == null || t.Id != current.Id))
                .OrderBy(t => t.StartTime).Take(10).Select(BusTripService.ToDto(db, false)).ToListAsync(ct);
            var recent = await mine.Where(t => t.TripStatus == TripStatus.Completed || t.TripStatus == TripStatus.Cancelled)
                .OrderByDescending(t => t.StartTime).Take(10).Select(BusTripService.ToDto(db, false)).ToListAsync(ct);
            return new BusDriverDashboardDto(driver, busList, current, upcoming, recent);
        }

        public async Task<TruckDriverDashboardDto> TruckDriverAsync(CancellationToken ct = default)
        {
            var driverId = me.TruckDriverId ?? throw new ForbiddenException("Your account is not linked to a truck driver record.");
            var driver = await DriverService.ProjectTruck(db.TruckDrivers.AsNoTracking().Where(d => d.Id == driverId), db).FirstOrDefaultAsync(ct);
            var truckList = await VehicleService.ProjectTrucks(db.Trucks.AsNoTracking().Where(b => b.truckDrivers!.Any(d => d.Id == driverId))).ToListAsync(ct);
            var mine = db.TruckTrips.AsNoTracking().Where(t => t.TruckDriverId == driverId);
            var now = DateTime.UtcNow;
            var (today, tomorrow) = clock.Day();
            var current = await mine.Where(t => TripRules.Running.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(TruckTripService.ToDto(db)).FirstOrDefaultAsync(ct);
            var todayTrips = await mine.Where(t => t.StartTime >= today && t.StartTime < tomorrow).OrderBy(t => t.StartTime).Select(TruckTripService.ToDto(db)).ToListAsync(ct);
            var upcoming = await mine.Where(t => t.TripStatus == TripStatus.Scheduled && t.StartTime >= tomorrow).OrderBy(t => t.StartTime).Take(10).Select(TruckTripService.ToDto(db)).ToListAsync(ct);
            double? distance = null;
            var withCoords = todayTrips.Where(t => t.Origin is not null && t.Destination is not null && t.Status != TripStatus.Cancelled).ToList();
            if (withCoords.Count > 0) distance = Math.Round(withCoords.Sum(t => Haversine(t.Origin!, t.Destination!)), 1);
            return new TruckDriverDashboardDto(driver, truckList, current, todayTrips, upcoming, todayTrips.Count(t => t.Status == TripStatus.Completed), distance);
        }

        public async Task<EmployeeDashboardDto> EmployeeAsync(CancellationToken ct = default)
        {
            var empId = me.EmployeeId;
            var unread = await db.Notifications.CountAsync(n => n.UserId == me.UserId && !n.IsRead, ct);
            if (empId is null) return new EmployeeDashboardDto(null, null, [], unread);
            var e = await db.Employees.AsNoTracking().Where(x => x.Id == empId)
                .Select(x => new EmployeeDto(x.Id, x.Name, x.Phone, x.Email, x.Department, x.IsActive, x.PickupLocation, x.PickupLatitude, x.PickupLongitude,
                    x.CompanyId, x.company!.Name, true, me.UserId)).FirstOrDefaultAsync(ct);
            var now = DateTime.UtcNow;
            var trips = db.BusTrips.AsNoTracking().Where(t => t.tripEmployees!.Any(a => a.EmployeeId == empId) && TripRules.Open.Contains(t.TripStatus) && t.EndTime >= now.AddHours(-12));
            var next = await trips.OrderBy(t => TripRules.Running.Contains(t.TripStatus) ? 0 : 1).ThenBy(t => t.StartTime).Select(BusTripService.ToDto(db, false)).FirstOrDefaultAsync(ct);
            EmployeeTransportDto? transport = null;
            if (next is not null)
            {
                var pickup = await db.BusTripEmployees.Where(a => a.BusTripId == next.Id && a.EmployeeId == empId).Select(a => a.PickupStatus).FirstAsync(ct);
                var bus = await db.Buses.AsNoTracking().Where(b => b.Id == next.BusId).Select(b => new VehicleMapDto(VehicleType.Bus, b.Id, b.PlateNumber, b.Status, b.CompanyId, null,
                    b.LastLatitude, b.LastLongitude, b.LastSpeedKmh, b.LastLocationAt, b.LastLatitude != null, next.Id, next.Status, next.BusDriverName)).FirstOrDefaultAsync(ct);
                transport = new EmployeeTransportDto(next, pickup, bus);
            }
            var upcoming = await trips.Where(t => next == null || t.Id != next.Id).OrderBy(t => t.StartTime).Take(10).Select(BusTripService.ToDto(db, false)).ToListAsync(ct);
            return new EmployeeDashboardDto(e, transport, upcoming, unread);
        }

        public Task<SystemStatusDto> SystemStatusAsync(CancellationToken ct = default)
        {
            var o = email.Value;
            var configured = o.Provider.Equals("Smtp", StringComparison.OrdinalIgnoreCase) ? !string.IsNullOrWhiteSpace(o.SmtpHost) : o.Provider.Equals("File", StringComparison.OrdinalIgnoreCase);
            var dbName = db.Database.GetDbConnection().Database;
            return Task.FromResult(new SystemStatusDto(o.Provider, configured, new Uri(geo.Value.BaseUrl).Host, !string.IsNullOrWhiteSpace(bootstrap.Value.SetupToken), env.EnvironmentName, DateTime.UtcNow,
                dbName, DevDatabase.Is(dbName)));
        }

        public DatabaseInfoDto DatabaseInfo() => new(DevDatabase.Is(db.Database.GetDbConnection().Database));

        internal static double Haversine(GeoPoint a, GeoPoint b)
        {
            const double R = 6371;
            double ToRad(double d) => d * Math.PI / 180;
            var dLat = ToRad(b.Latitude - a.Latitude);
            var dLng = ToRad(b.Longitude - a.Longitude);
            var h = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) + Math.Cos(ToRad(a.Latitude)) * Math.Cos(ToRad(b.Latitude)) * Math.Sin(dLng / 2) * Math.Sin(dLng / 2);
            return 2 * R * Math.Asin(Math.Sqrt(h));
        }
    }

    /// <summary>The test-data database (see SETUP_GUIDE.md): "Eva_Transport_API_Dev", or any database whose name ends in "_Dev".</summary>
    public static class DevDatabase
    {
        public const string Name = "Eva_Transport_API_Dev";
        public static bool Is(string? databaseName) =>
            !string.IsNullOrEmpty(databaseName) && (databaseName.Equals(Name, StringComparison.OrdinalIgnoreCase) || databaseName.EndsWith("_Dev", StringComparison.OrdinalIgnoreCase));
    }
}
