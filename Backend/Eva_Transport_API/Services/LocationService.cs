using System.Collections.Concurrent;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Hubs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Models.Tracking;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace Eva_Transport_API.Services
{
    public interface ILocationService
    {
        Task<VehicleLocationDto> RecordAsync(LocationUpdateRequest req, CancellationToken ct = default);
        Task<MapDataDto> MapAsync(int? companyId, CancellationToken ct = default);
        Task<IReadOnlyList<LocationPointDto>> HistoryAsync(VehicleType type, int vehicleId, LocationHistoryQuery q, CancellationToken ct = default);
    }

    public sealed class LocationService(AppDbContext db, ICurrentUser me, IRealtime realtime, BusinessClock clock, IEtaService eta) : ILocationService
    {
        /// <summary>
        /// Stores a GPS fix sent by the device of a driver assigned to the vehicle. Locations are never invented:
        /// only authenticated drivers can report, and only for their own vehicle.
        /// </summary>
        public async Task<VehicleLocationDto> RecordAsync(LocationUpdateRequest req, CancellationToken ct = default)
        {
            var type = req.VehicleType!.Value;
            var now = DateTime.UtcNow;
            var recordedAt = req.RecordedAt.HasValue ? TripRules.Utc(req.RecordedAt.Value) : now;
            if (recordedAt > now.AddMinutes(2)) throw new BadRequestException("The location timestamp is in the future.");
            if (recordedAt < now.AddHours(-24)) throw new BadRequestException("The location timestamp is too old.");

            int companyId; string plate; int? tripId = null; TripStatus? tripStatus = null; List<string> watchers = [];
            var location = new VehicleLocation
            {
                VehicleType = type, Latitude = req.Latitude, Longitude = req.Longitude, AccuracyMeters = req.AccuracyMeters,
                SpeedKmh = req.SpeedKmh, Heading = req.Heading, RecordedAt = recordedAt, ReceivedAt = now, ReportedByUserId = me.UserId
            };

            if (type == VehicleType.Bus)
            {
                var driverId = me.BusDriverId ?? throw new ForbiddenException("Only bus drivers can report bus locations.");
                var bus = await db.Buses.FirstOrDefaultAsync(b => b.Id == req.VehicleId, ct) ?? throw new NotFoundException("Bus not found.");
                var trip = await db.BusTrips.Where(t => t.BusId == bus.Id && t.BusDriverId == driverId && TripRules.Running.Contains(t.TripStatus))
                    .OrderBy(t => t.StartTime).Select(t => new { t.Id, t.TripStatus }).FirstOrDefaultAsync(ct);
                var assigned = trip is not null || await db.Buses.AnyAsync(b => b.Id == bus.Id && b.busDrivers!.Any(d => d.Id == driverId), ct);
                if (!assigned || bus.CompanyId != me.CompanyId) throw new ForbiddenException("You are not assigned to this bus.");
                location.BusId = bus.Id; location.BusTripId = trip?.Id;
                if (bus.LastLocationAt is null || recordedAt >= bus.LastLocationAt)
                {
                    bus.LastLatitude = req.Latitude; bus.LastLongitude = req.Longitude; bus.LastSpeedKmh = req.SpeedKmh; bus.LastHeading = req.Heading; bus.LastLocationAt = recordedAt;
                }
                (companyId, plate, tripId, tripStatus) = (bus.CompanyId, bus.PlateNumber, trip?.Id, trip?.TripStatus);
                if (trip is not null)
                    watchers = await db.Users.Where(u => u.EmployeeId != null && db.BusTripEmployees.Any(a => a.BusTripId == trip.Id && a.EmployeeId == u.EmployeeId)).Select(u => u.Id).ToListAsync(ct);
            }
            else
            {
                var driverId = me.TruckDriverId ?? throw new ForbiddenException("Only truck drivers can report truck locations.");
                var truck = await db.Trucks.FirstOrDefaultAsync(b => b.Id == req.VehicleId, ct) ?? throw new NotFoundException("Truck not found.");
                var trip = await db.TruckTrips.Where(t => t.TruckId == truck.Id && t.TruckDriverId == driverId && TripRules.Running.Contains(t.TripStatus))
                    .OrderBy(t => t.StartTime).Select(t => new { t.Id, t.TripStatus }).FirstOrDefaultAsync(ct);
                var assigned = trip is not null || await db.Trucks.AnyAsync(b => b.Id == truck.Id && b.truckDrivers!.Any(d => d.Id == driverId), ct);
                if (!assigned || truck.CompanyId != me.CompanyId) throw new ForbiddenException("You are not assigned to this truck.");
                location.TruckId = truck.Id; location.TruckTripId = trip?.Id;
                if (truck.LastLocationAt is null || recordedAt >= truck.LastLocationAt)
                {
                    truck.LastLatitude = req.Latitude; truck.LastLongitude = req.Longitude; truck.LastSpeedKmh = req.SpeedKmh; truck.LastHeading = req.Heading; truck.LastLocationAt = recordedAt;
                }
                (companyId, plate, tripId, tripStatus) = (truck.CompanyId, truck.PlateNumber, trip?.Id, trip?.TripStatus);
            }

            db.VehicleLocations.Add(location);
            await db.SaveChangesAsync(ct);
            var dto = new VehicleLocationDto(type, req.VehicleId, plate, companyId, req.Latitude, req.Longitude, req.SpeedKmh, req.Heading, req.AccuracyMeters, recordedAt, tripId, tripStatus);
            await realtime.ToTrackingAsync(companyId, watchers.Append(me.UserId), dto);
            // "Your bus is about 1 km away" / "has arrived" – once per employee and trip
            if (type == VehicleType.Bus && tripId is int busTripId) await eta.NotifyApproachAsync(busTripId, ct);
            return dto;
        }

        public async Task<MapDataDto> MapAsync(int? companyId, CancellationToken ct = default)
        {
            var today = clock.Day().StartUtc; // local business day
            var horizon = DateTime.UtcNow.AddHours(24);
            var vehicles = new List<VehicleMapDto>();
            var routes = new List<RouteDto>();
            var pickups = new List<PickupPointDto>();

            // Which buses / trucks / trips the caller may see.
            var buses = db.Buses.AsNoTracking().AsQueryable();
            var trucks = db.Trucks.AsNoTracking().AsQueryable();
            var busTrips = db.BusTrips.AsNoTracking().Where(t => (TripRules.Running.Contains(t.TripStatus) || (t.TripStatus == TripStatus.Scheduled && t.StartTime < horizon && t.EndTime >= today)));
            var truckTrips = db.TruckTrips.AsNoTracking().Where(t => (TripRules.Running.Contains(t.TripStatus) || (t.TripStatus == TripStatus.Scheduled && t.StartTime < horizon && t.EndTime >= today)));

            if (me.IsManager)
            {
                var scope = me.ScopeCompany(companyId);
                if (scope.HasValue)
                {
                    buses = buses.Where(b => b.CompanyId == scope); trucks = trucks.Where(b => b.CompanyId == scope);
                    busTrips = busTrips.Where(t => t.bus!.CompanyId == scope); truckTrips = truckTrips.Where(t => t.truck!.CompanyId == scope);
                }
            }
            else if (me.BusDriverId is { } bd)
            {
                busTrips = busTrips.Where(t => t.BusDriverId == bd);
                buses = buses.Where(b => b.busDrivers!.Any(d => d.Id == bd) || busTrips.Any(t => t.BusId == b.Id));
                trucks = trucks.Where(_ => false); truckTrips = truckTrips.Where(_ => false);
            }
            else if (me.TruckDriverId is { } td)
            {
                truckTrips = truckTrips.Where(t => t.TruckDriverId == td);
                trucks = trucks.Where(b => b.truckDrivers!.Any(d => d.Id == td) || truckTrips.Any(t => t.TruckId == b.Id));
                buses = buses.Where(_ => false); busTrips = busTrips.Where(_ => false);
            }
            else if (me.EmployeeId is { } emp)
            {
                // Employees see only the bus of their own current/next trip and their own pickup point.
                busTrips = busTrips.Where(t => t.tripEmployees!.Any(a => a.EmployeeId == emp)).OrderBy(t => t.StartTime).Take(1);
                buses = buses.Where(b => busTrips.Any(t => t.BusId == b.Id));
                trucks = trucks.Where(_ => false); truckTrips = truckTrips.Where(_ => false);
            }
            else throw new ForbiddenException();

            vehicles.AddRange(await buses.Select(b => new VehicleMapDto(VehicleType.Bus, b.Id, b.PlateNumber, b.Status, b.CompanyId, b.company!.Name,
                b.LastLatitude, b.LastLongitude, b.LastSpeedKmh, b.LastLocationAt, b.LastLatitude != null && b.LastLongitude != null,
                b.busTrips!.Where(t => TripRules.Running.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(t => (int?)t.Id).FirstOrDefault(),
                b.busTrips!.Where(t => TripRules.Running.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(t => (TripStatus?)t.TripStatus).FirstOrDefault(),
                b.busTrips!.Where(t => TripRules.Running.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(t => t.busDriver!.Name).FirstOrDefault())).ToListAsync(ct));
            vehicles.AddRange(await trucks.Select(b => new VehicleMapDto(VehicleType.Truck, b.Id, b.PlateNumber, b.Status, b.CompanyId, b.company!.Name,
                b.LastLatitude, b.LastLongitude, b.LastSpeedKmh, b.LastLocationAt, b.LastLatitude != null && b.LastLongitude != null,
                b.trucktrips!.Where(t => TripRules.Running.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(t => (int?)t.Id).FirstOrDefault(),
                b.trucktrips!.Where(t => TripRules.Running.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(t => (TripStatus?)t.TripStatus).FirstOrDefault(),
                b.trucktrips!.Where(t => TripRules.Running.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(t => t.truckDriver!.Name).FirstOrDefault())).ToListAsync(ct));

            var bt = await busTrips.Take(100).Select(t => new
            {
                t.Id, t.TripStatus, t.StartLatitude, t.StartLongitude, t.StartLocationName, t.DestinationLatitude, t.DestinationLongitude, t.DestinationName,
                Stops = t.tripEmployees!.OrderBy(a => a.PickupOrder).Select(a => new { a.EmployeeId, a.employee!.Name, a.employee.PickupLocation, a.employee.PickupLatitude, a.employee.PickupLongitude, a.PickupStatus }).ToList()
            }).ToListAsync(ct);
            var busTripIds = bt.Select(t => t.Id).ToList();
            var busTrails = await db.VehicleLocations.AsNoTracking().Where(l => l.BusTripId != null && busTripIds.Contains(l.BusTripId.Value))
                .OrderBy(l => l.RecordedAt).Select(l => new { TripId = l.BusTripId!.Value, P = new LocationPointDto(l.Latitude, l.Longitude, l.SpeedKmh, l.RecordedAt) }).ToListAsync(ct);

            foreach (var t in bt)
            {
                var stops = t.Stops.Where(s => s.PickupLatitude != null && s.PickupLongitude != null)
                    .Where(s => me.EmployeeId is null || s.EmployeeId == me.EmployeeId) // employees only see their own stop
                    .Select(s => new PickupPointDto(s.EmployeeId, s.Name, s.PickupLocation, s.PickupLatitude!.Value, s.PickupLongitude!.Value, s.PickupStatus)).ToList();
                pickups.AddRange(stops);
                var path = new List<GeoPoint>();
                if (t.StartLatitude is { } sl && t.StartLongitude is { } sg) path.Add(new GeoPoint(sl, sg, t.StartLocationName));
                if (me.EmployeeId is null) path.AddRange(stops.Select(s => new GeoPoint(s.Latitude, s.Longitude, s.Name)));
                if (t.DestinationLatitude is { } dl && t.DestinationLongitude is { } dg) path.Add(new GeoPoint(dl, dg, t.DestinationName));
                routes.Add(new RouteDto(VehicleType.Bus, t.Id, t.TripStatus, path, busTrails.Where(x => x.TripId == t.Id).Select(x => x.P).ToList(), stops));
            }

            var tt = await truckTrips.Take(100).Select(t => new { t.Id, t.TripStatus, t.OriginLatitude, t.OriginLongitude, t.OriginName, t.DestinationLatitude, t.DestinationLongitude, t.DestinationName }).ToListAsync(ct);
            var truckTripIds = tt.Select(t => t.Id).ToList();
            var truckTrails = await db.VehicleLocations.AsNoTracking().Where(l => l.TruckTripId != null && truckTripIds.Contains(l.TruckTripId.Value))
                .OrderBy(l => l.RecordedAt).Select(l => new { TripId = l.TruckTripId!.Value, P = new LocationPointDto(l.Latitude, l.Longitude, l.SpeedKmh, l.RecordedAt) }).ToListAsync(ct);
            foreach (var t in tt)
            {
                var path = new List<GeoPoint>();
                if (t.OriginLatitude is { } ol && t.OriginLongitude is { } og) path.Add(new GeoPoint(ol, og, t.OriginName));
                if (t.DestinationLatitude is { } dl && t.DestinationLongitude is { } dg) path.Add(new GeoPoint(dl, dg, t.DestinationName));
                routes.Add(new RouteDto(VehicleType.Truck, t.Id, t.TripStatus, path, truckTrails.Where(x => x.TripId == t.Id).Select(x => x.P).ToList(), []));
            }

            // Employees with coordinates but no trip yet (managers only) – shown as pickup points.
            if (me.IsManager)
            {
                var scope = me.ScopeCompany(companyId);
                var shown = pickups.Select(p => p.EmployeeId).ToHashSet();
                var extra = await db.Employees.AsNoTracking().Where(e => e.IsActive && e.PickupLatitude != null && e.PickupLongitude != null && (scope == null || e.CompanyId == scope))
                    .Take(500).Select(e => new PickupPointDto(e.Id, e.Name, e.PickupLocation, e.PickupLatitude!.Value, e.PickupLongitude!.Value, null)).ToListAsync(ct);
                pickups.AddRange(extra.Where(e => !shown.Contains(e.EmployeeId)));
            }
            else if (me.EmployeeId is { } empId && pickups.All(p => p.EmployeeId != empId))
            {
                var own = await db.Employees.AsNoTracking().Where(e => e.Id == empId && e.PickupLatitude != null && e.PickupLongitude != null)
                    .Select(e => new PickupPointDto(e.Id, e.Name, e.PickupLocation, e.PickupLatitude!.Value, e.PickupLongitude!.Value, null)).FirstOrDefaultAsync(ct);
                if (own is not null) pickups.Add(own);
            }

            return new MapDataDto(vehicles, pickups, routes, vehicles.Count(v => !v.HasLocation));
        }

        public async Task<IReadOnlyList<LocationPointDto>> HistoryAsync(VehicleType type, int vehicleId, LocationHistoryQuery q, CancellationToken ct = default)
        {
            int companyId;
            if (type == VehicleType.Bus)
            {
                var bus = await db.Buses.AsNoTracking().Where(b => b.Id == vehicleId).Select(b => new { b.CompanyId, Drivers = b.busDrivers!.Select(d => d.Id).ToList() }).FirstOrDefaultAsync(ct)
                    ?? throw new NotFoundException("Bus not found.");
                companyId = bus.CompanyId;
                if (!me.IsManager && !bus.Drivers.Contains(me.BusDriverId ?? -1)) throw new ForbiddenException();
            }
            else
            {
                var truck = await db.Trucks.AsNoTracking().Where(b => b.Id == vehicleId).Select(b => new { b.CompanyId, Drivers = b.truckDrivers!.Select(d => d.Id).ToList() }).FirstOrDefaultAsync(ct)
                    ?? throw new NotFoundException("Truck not found.");
                companyId = truck.CompanyId;
                if (!me.IsManager && !truck.Drivers.Contains(me.TruckDriverId ?? -1)) throw new ForbiddenException();
            }
            me.EnsureCompany(companyId);

            var from = q.From.HasValue ? TripRules.Utc(q.From.Value) : DateTime.UtcNow.AddHours(-24);
            var to = q.To.HasValue ? TripRules.Utc(q.To.Value) : DateTime.UtcNow.AddMinutes(5);
            var query = db.VehicleLocations.AsNoTracking().Where(l => l.RecordedAt >= from && l.RecordedAt <= to);
            query = type == VehicleType.Bus ? query.Where(l => l.BusId == vehicleId) : query.Where(l => l.TruckId == vehicleId);
            if (q.TripId.HasValue) query = type == VehicleType.Bus ? query.Where(l => l.BusTripId == q.TripId) : query.Where(l => l.TruckTripId == q.TripId);
            var items = await query.OrderByDescending(l => l.RecordedAt).Take(q.Take)
                .Select(l => new LocationPointDto(l.Latitude, l.Longitude, l.SpeedKmh, l.RecordedAt)).ToListAsync(ct);
            items.Reverse();
            return items;
        }
    }

    public interface IGeocodingService
    {
        Task<IReadOnlyList<GeocodeResultDto>> SearchAsync(string query, CancellationToken ct = default);
        Task<GeocodeResultDto?> ReverseAsync(double lat, double lng, CancellationToken ct = default);
    }

    /// <summary>OpenStreetMap Nominatim client with caching and the 1 request/second usage-policy limit.</summary>
    public sealed class NominatimGeocodingService(HttpClient http, IMemoryCache cache, ILogger<NominatimGeocodingService> logger, IOptions<GeocodingOptions> options) : IGeocodingService
    {
        private static readonly SemaphoreSlim Gate = new(1, 1);
        private static DateTime _last = DateTime.MinValue;

        private sealed record NominatimItem([property: JsonPropertyName("display_name")] string DisplayName, [property: JsonPropertyName("lat")] string Lat, [property: JsonPropertyName("lon")] string Lon);

        public async Task<IReadOnlyList<GeocodeResultDto>> SearchAsync(string query, CancellationToken ct = default)
        {
            var q = query.Trim();
            if (q.Length < 3) return [];
            return await cache.GetOrCreateAsync("geo:s:" + q.ToLowerInvariant(), async e =>
            {
                e.AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(12);
                var items = await GetAsync<List<NominatimItem>>($"search?format=jsonv2&limit=5&q={Uri.EscapeDataString(q)}{EmailParam()}", ct) ?? [];
                return (IReadOnlyList<GeocodeResultDto>)items.Select(Map).Where(x => x is not null).Cast<GeocodeResultDto>().ToList();
            }) ?? [];
        }

        public async Task<GeocodeResultDto?> ReverseAsync(double lat, double lng, CancellationToken ct = default)
        {
            var key = FormattableString.Invariant($"geo:r:{lat:F5},{lng:F5}");
            return await cache.GetOrCreateAsync(key, async e =>
            {
                e.AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(12);
                var item = await GetAsync<NominatimItem>(FormattableString.Invariant($"reverse?format=jsonv2&lat={lat}&lon={lng}") + EmailParam(), ct);
                return item is null ? null : Map(item);
            });
        }

        private string EmailParam() => string.IsNullOrWhiteSpace(options.Value.Email) ? "" : "&email=" + Uri.EscapeDataString(options.Value.Email);

        private static GeocodeResultDto? Map(NominatimItem i)
            => double.TryParse(i.Lat, System.Globalization.CultureInfo.InvariantCulture, out var la) && double.TryParse(i.Lon, System.Globalization.CultureInfo.InvariantCulture, out var lo)
                ? new GeocodeResultDto(i.DisplayName, la, lo) : null;

        private async Task<T?> GetAsync<T>(string url, CancellationToken ct)
        {
            await Gate.WaitAsync(ct);
            try
            {
                var wait = _last.AddSeconds(1) - DateTime.UtcNow;
                if (wait > TimeSpan.Zero) await Task.Delay(wait, ct);
                _last = DateTime.UtcNow;
                using var res = await http.GetAsync(url, ct);
                if (!res.IsSuccessStatusCode)
                {
                    logger.LogWarning("Geocoding provider returned {Status}", (int)res.StatusCode);
                    throw new BadRequestException("The geocoding service is unavailable right now.");
                }
                return await res.Content.ReadFromJsonAsync<T>(ct);
            }
            catch (HttpRequestException ex)
            {
                logger.LogWarning(ex, "Geocoding request failed");
                throw new BadRequestException("The geocoding service is unavailable right now.");
            }
            finally { Gate.Release(); }
        }
    }
}
