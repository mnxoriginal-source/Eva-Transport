using System.Linq.Expressions;
using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Models.AboutBus;
using Eva_Transport_API.Models.AboutTruck;
using Microsoft.EntityFrameworkCore;

namespace Eva_Transport_API.Services
{
    public static class TripRules
    {
        public static readonly TripStatus[] Open = [TripStatus.Scheduled, TripStatus.InProgress, TripStatus.Delayed];
        public static readonly TripStatus[] Running = [TripStatus.InProgress, TripStatus.Delayed];

        public static bool CanTransition(TripStatus from, TripStatus to) => (from, to) switch
        {
            (TripStatus.Scheduled, TripStatus.InProgress or TripStatus.Delayed or TripStatus.Cancelled) => true,
            (TripStatus.InProgress, TripStatus.Delayed or TripStatus.Completed or TripStatus.Cancelled) => true,
            (TripStatus.Delayed, TripStatus.InProgress or TripStatus.Completed or TripStatus.Cancelled) => true,
            _ => from == to && from is TripStatus.InProgress or TripStatus.Delayed // allow note updates
        };

        public static void ValidateTimes(DateTime? start, DateTime? end)
        {
            if (start is null || end is null) throw new BadRequestException("Start and end times are required.");
            if (end <= start) throw new BadRequestException("End time must be after start time.");
            if ((end.Value - start.Value).TotalHours > 24) throw new BadRequestException("A trip cannot last more than 24 hours.");
        }

        /// <summary>A trip is driven by the vehicle's assigned driver (one driver per vehicle, set in Fleet / Drivers).</summary>
        public static void EnsureAssignedDriver(string field, string kind, string plate, int driverId, string driverName, IEnumerable<(int Id, string Name)> assigned)
        {
            var current = assigned.FirstOrDefault();
            if (current.Id == driverId) return;
            throw new FieldException(field, current.Id == 0
                ? $"{driverName} is not the driver of {kind} {plate}: this {kind} has no assigned driver. Assign {driverName} to it in Fleet first, or leave the driver empty."
                : $"{driverName} is not the driver of {kind} {plate}. Its assigned driver is {current.Name}. Choose {current.Name}, or change the {kind}'s driver in Fleet first.");
        }

        public static DateTime Utc(DateTime d) => d.Kind switch
        {
            DateTimeKind.Utc => d,
            DateTimeKind.Local => d.ToUniversalTime(),
            _ => DateTime.SpecifyKind(d, DateTimeKind.Utc)
        };
    }

    public interface IBusTripService
    {
        Task<PagedResult<BusTripDto>> ListAsync(TripQuery q, CancellationToken ct = default);
        Task<BusTripDto> GetAsync(int id, CancellationToken ct = default);
        Task<BusTripDto> CreateAsync(BusTripRequest req, CancellationToken ct = default);
        Task<BusTripDto> UpdateAsync(int id, BusTripRequest req, CancellationToken ct = default);
        Task<BusTripDto> UpdateStatusAsync(int id, TripStatusRequest req, CancellationToken ct = default);
        Task<BusTripDto> UpdatePickupAsync(int id, int employeeId, PickupStatusRequest req, CancellationToken ct = default);
        Task DeleteAsync(int id, CancellationToken ct = default);
        IQueryable<BusTrip> Visible();
    }

    public sealed class BusTripService(AppDbContext db, ICurrentUser me, INotificationService notifications, BusinessClock clock) : IBusTripService
    {
        internal static Expression<Func<BusTrip, BusTripDto>> ToDto(AppDbContext db, bool withEmployees) => t => new BusTripDto(
            t.Id, t.TripDate, t.StartTime, t.EndTime, t.TripStatus, t.StatusNote, t.RouteName,
            t.StartLatitude != null && t.StartLongitude != null ? new GeoPoint(t.StartLatitude.Value, t.StartLongitude.Value, t.StartLocationName) : null,
            t.DestinationLatitude != null && t.DestinationLongitude != null ? new GeoPoint(t.DestinationLatitude.Value, t.DestinationLongitude.Value, t.DestinationName) : null,
            t.ActualStartTime, t.ActualEndTime, t.BusId, t.bus!.PlateNumber, t.bus.CompanyId,
            t.BusDriverId, t.busDriver != null ? t.busDriver.Name : null,
            db.Users.Where(u => u.BusDriverId != null && u.BusDriverId == t.BusDriverId).Select(u => u.Id).FirstOrDefault(),
            t.tripEmployees!.Count(),
            withEmployees
                ? t.tripEmployees!.OrderBy(a => a.PickupOrder).Select(a => new TripEmployeeDto(a.EmployeeId, a.employee!.Name, a.employee.Phone,
                    a.employee.PickupLocation, a.employee.PickupLatitude, a.employee.PickupLongitude, a.PickupStatus, a.PickupOrder, a.PickedUpAt,
                    db.Users.Where(u => u.EmployeeId == a.EmployeeId).Select(u => u.Id).FirstOrDefault())).ToList()
                : null,
            // Shown to the passengers of the trip so they can call their driver.
            t.busDriver != null ? t.busDriver.Phone : null);

        public IQueryable<BusTrip> Visible()
        {
            var q = db.BusTrips.AsNoTracking().AsQueryable();
            if (me.IsAdmin) return q;
            if (me.IsSupervisor) return q.Where(t => t.bus!.CompanyId == me.CompanyId);
            if (me.BusDriverId is { } d) return q.Where(t => t.BusDriverId == d);
            if (me.EmployeeId is { } e) return q.Where(t => t.tripEmployees!.Any(a => a.EmployeeId == e));
            throw new ForbiddenException();
        }

        public async Task<PagedResult<BusTripDto>> ListAsync(TripQuery q, CancellationToken ct = default)
        {
            var query = Visible();
            if (q.CompanyId.HasValue) query = query.Where(t => t.bus!.CompanyId == q.CompanyId);
            if (q.VehicleId.HasValue) query = query.Where(t => t.BusId == q.VehicleId);
            if (q.DriverId.HasValue) query = query.Where(t => t.BusDriverId == q.DriverId);
            if (q.Status.HasValue) query = query.Where(t => t.TripStatus == q.Status);
            if (q.From.HasValue) { var f = TripRules.Utc(q.From.Value); query = query.Where(t => t.EndTime >= f); }
            if (q.To.HasValue) { var to = TripRules.Utc(q.To.Value); query = query.Where(t => t.StartTime <= to); }
            if (!string.IsNullOrWhiteSpace(q.Search))
                query = query.Where(t => (t.RouteName != null && t.RouteName.Contains(q.Search)) || t.bus!.PlateNumber.Contains(q.Search)
                    || (t.DestinationName != null && t.DestinationName.Contains(q.Search)) || (t.busDriver != null && t.busDriver.Name.Contains(q.Search)));
            var sorts = QueryableExtensions.Sorts<BusTrip>(("startTime", t => t.StartTime), ("status", t => t.TripStatus), ("id", t => t.Id));
            return await query.ApplySort(q, sorts, "startTime", defaultDescending: true).ToPagedAsync(q, ToDto(db, false), ct);
        }

        public async Task<BusTripDto> GetAsync(int id, CancellationToken ct = default)
            => await Visible().Where(t => t.Id == id).Select(ToDto(db, true)).FirstOrDefaultAsync(ct) ?? throw new NotFoundException("Trip not found.");

        public async Task<BusTripDto> CreateAsync(BusTripRequest req, CancellationToken ct = default)
        {
            var trip = new BusTrip();
            await ApplyAsync(trip, req, ct);
            db.BusTrips.Add(trip);
            await db.SaveChangesAsync(ct);
            await NotifyAssignmentAsync(trip.Id, isNew: true, ct);
            return await GetAsync(trip.Id, ct);
        }

        public async Task<BusTripDto> UpdateAsync(int id, BusTripRequest req, CancellationToken ct = default)
        {
            var trip = await db.BusTrips.Include(t => t.bus).Include(t => t.tripEmployees).FirstOrDefaultAsync(t => t.Id == id, ct) ?? throw new NotFoundException("Trip not found.");
            me.EnsureCompany(trip.bus!.CompanyId);
            if (trip.TripStatus is TripStatus.Completed or TripStatus.Cancelled) throw new BadRequestException("Completed or cancelled trips cannot be edited.");
            await ApplyAsync(trip, req, ct);
            await db.SaveChangesAsync(ct);
            await NotifyAssignmentAsync(id, isNew: false, ct);
            return await GetAsync(id, ct);
        }

        private async Task ApplyAsync(BusTrip trip, BusTripRequest req, CancellationToken ct)
        {
            TripRules.ValidateTimes(req.StartTime, req.EndTime);
            var start = TripRules.Utc(req.StartTime!.Value);
            var end = TripRules.Utc(req.EndTime!.Value);
            ValidatePoint(req.StartLatitude, req.StartLongitude, "start");
            ValidatePoint(req.DestinationLatitude, req.DestinationLongitude, "destination");

            var bus = await db.Buses.Include(b => b.busDrivers).FirstOrDefaultAsync(b => b.Id == req.BusId, ct) ?? throw new BadRequestException("Bus not found.");
            me.EnsureCompany(bus.CompanyId);
            if (!bus.Status) throw new BadRequestException("The selected bus is not active.");
            if (trip.Id != 0 && trip.BusId != bus.Id && trip.bus is not null && trip.bus.CompanyId != bus.CompanyId)
                throw new BadRequestException("A trip cannot be moved to another company's bus.");

            if (req.BusDriverId.HasValue)
            {
                var driver = await db.BusDrivers.FirstOrDefaultAsync(d => d.Id == req.BusDriverId, ct) ?? throw new BadRequestException("Driver not found.");
                if (driver.CompanyId != bus.CompanyId) throw new BadRequestException("The driver belongs to another company.");
                TripRules.EnsureAssignedDriver("BusDriverId", "bus", bus.PlateNumber, driver.Id, driver.Name, bus.busDrivers!.Select(d => (d.Id, d.Name)));
                if (!driver.Status) throw new BadRequestException("The selected driver is not active.");
                if (await db.BusTrips.AnyAsync(t => t.Id != trip.Id && t.BusDriverId == driver.Id && TripRules.Open.Contains(t.TripStatus) && t.StartTime < end && t.EndTime > start, ct))
                    throw new ConflictException("The driver already has a trip in this time window.");
            }
            if (await db.BusTrips.AnyAsync(t => t.Id != trip.Id && t.BusId == bus.Id && TripRules.Open.Contains(t.TripStatus) && t.StartTime < end && t.EndTime > start, ct))
                throw new ConflictException("The bus already has a trip in this time window.");

            var employeeIds = req.EmployeeIds.Distinct().ToList();
            if (employeeIds.Count > bus.Capacity) throw new BadRequestException($"The bus capacity ({bus.Capacity}) is lower than the number of employees.");
            var employees = await db.Employees.Where(e => employeeIds.Contains(e.Id)).Select(e => new { e.Id, e.CompanyId, e.IsActive }).ToListAsync(ct);
            if (employees.Count != employeeIds.Count) throw new BadRequestException("One or more employees were not found.");
            if (employees.Any(e => e.CompanyId != bus.CompanyId)) throw new BadRequestException("All employees must belong to the bus's company.");
            if (employees.Any(e => !e.IsActive)) throw new BadRequestException("Inactive employees cannot be assigned to trips.");

            trip.BusId = bus.Id;
            trip.BusDriverId = req.BusDriverId;
            trip.StartTime = start;
            trip.EndTime = end;
            trip.TripDate = clock.LocalDate(start).ToDateTime(TimeOnly.MinValue); // local business date
            trip.RouteName = req.RouteName?.Trim();
            trip.StartLocationName = req.StartLocationName?.Trim();
            trip.StartLatitude = req.StartLatitude;
            trip.StartLongitude = req.StartLongitude;
            trip.DestinationName = req.DestinationName?.Trim();
            trip.DestinationLatitude = req.DestinationLatitude;
            trip.DestinationLongitude = req.DestinationLongitude;
            trip.Status = trip.TripStatus != TripStatus.Cancelled;

            // Sync employees, keeping pickup status of employees that stay on the trip.
            var existing = trip.tripEmployees!.ToDictionary(a => a.EmployeeId);
            foreach (var removed in existing.Values.Where(a => !employeeIds.Contains(a.EmployeeId)).ToList())
                trip.tripEmployees!.Remove(removed);
            for (var i = 0; i < employeeIds.Count; i++)
            {
                if (existing.TryGetValue(employeeIds[i], out var a)) a.PickupOrder = i;
                else trip.tripEmployees!.Add(new BusTripEmployee { EmployeeId = employeeIds[i], PickupOrder = i });
            }
        }

        public async Task<BusTripDto> UpdateStatusAsync(int id, TripStatusRequest req, CancellationToken ct = default)
        {
            var trip = await db.BusTrips.Include(t => t.bus).FirstOrDefaultAsync(t => t.Id == id, ct) ?? throw new NotFoundException("Trip not found.");
            var isDriver = me.BusDriverId.HasValue && trip.BusDriverId == me.BusDriverId;
            if (!isDriver) { if (!me.IsManager) throw new ForbiddenException(); me.EnsureCompany(trip.bus!.CompanyId); }
            var to = req.Status!.Value;
            if (isDriver && !me.IsManager && to == TripStatus.Cancelled) throw new ForbiddenException("Only supervisors or administrators can cancel trips.");
            if (!TripRules.CanTransition(trip.TripStatus, to)) throw new BadRequestException($"Cannot change trip status from {trip.TripStatus} to {to}.");

            var now = DateTime.UtcNow;
            if (to == TripStatus.InProgress && trip.ActualStartTime is null) trip.ActualStartTime = now;
            if (to == TripStatus.Completed) { trip.ActualEndTime = now; trip.ActualStartTime ??= now; }
            trip.TripStatus = to;
            trip.Status = to != TripStatus.Cancelled;
            trip.StatusNote = req.Note?.Trim();
            await db.SaveChangesAsync(ct);

            var title = $"Bus trip #{trip.Id}: {to}";
            var msg = $"Bus {trip.bus!.PlateNumber} trip status is now {to}." + (string.IsNullOrWhiteSpace(req.Note) ? "" : $" Note: {req.Note!.Trim()}");
            var employeeUsers = await db.Users.Where(u => u.EmployeeId != null && db.BusTripEmployees.Any(a => a.BusTripId == id && a.EmployeeId == u.EmployeeId)).Select(u => u.Id).ToListAsync(ct);
            var text = NotificationText.Of("busTripStatus", ("id", trip.Id), ("plate", trip.bus.PlateNumber), ("tripStatus", to), ("note", req.Note?.Trim()));
            await notifications.NotifyAsync(employeeUsers, NotificationType.Trip, title, msg, "/trips/bus/" + id, "BusTrip", id.ToString(), ct, text);
            await notifications.NotifyManagersAsync(trip.bus.CompanyId, NotificationType.Trip, title, msg, "/trips/bus/" + id, "BusTrip", id.ToString(), me.UserId, ct, text);
            if (!isDriver)
            {
                var driverUser = await db.Users.Where(u => u.BusDriverId != null && u.BusDriverId == trip.BusDriverId).Select(u => u.Id).FirstOrDefaultAsync(ct);
                if (driverUser is not null) await notifications.NotifyAsync([driverUser], NotificationType.Trip, title, msg, "/trips/bus/" + id, "BusTrip", id.ToString(), ct, text);
            }
            return await GetAsync(id, ct);
        }

        public async Task<BusTripDto> UpdatePickupAsync(int id, int employeeId, PickupStatusRequest req, CancellationToken ct = default)
        {
            var trip = await db.BusTrips.Include(t => t.bus).FirstOrDefaultAsync(t => t.Id == id, ct) ?? throw new NotFoundException("Trip not found.");
            var isDriver = me.BusDriverId.HasValue && trip.BusDriverId == me.BusDriverId;
            if (!isDriver) { if (!me.IsManager) throw new ForbiddenException(); me.EnsureCompany(trip.bus!.CompanyId); }
            if (trip.TripStatus is TripStatus.Completed or TripStatus.Cancelled) throw new BadRequestException("The trip is closed.");
            var a = await db.BusTripEmployees.FirstOrDefaultAsync(x => x.BusTripId == id && x.EmployeeId == employeeId, ct)
                ?? throw new NotFoundException("The employee is not assigned to this trip.");
            a.PickupStatus = req.Status!.Value;
            a.PickedUpAt = a.PickupStatus == PickupStatus.PickedUp ? DateTime.UtcNow : a.PickedUpAt;
            await db.SaveChangesAsync(ct);
            var userId = await db.Users.Where(u => u.EmployeeId == employeeId).Select(u => u.Id).FirstOrDefaultAsync(ct);
            if (userId is not null)
                await notifications.NotifyAsync([userId], NotificationType.Trip, "Pickup update", $"Your pickup status for bus {trip.bus!.PlateNumber} is now {a.PickupStatus}.", "/trips/bus/" + id, "BusTrip", id.ToString(), ct,
                    NotificationText.Of("pickupUpdate", ("plate", trip.bus!.PlateNumber), ("pickupStatus", a.PickupStatus)));
            return await GetAsync(id, ct);
        }

        public async Task DeleteAsync(int id, CancellationToken ct = default)
        {
            var trip = await db.BusTrips.Include(t => t.bus).FirstOrDefaultAsync(t => t.Id == id, ct) ?? throw new NotFoundException("Trip not found.");
            me.EnsureCompany(trip.bus!.CompanyId);
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            await db.Reports.Where(r => r.BusTripId == id).ExecuteUpdateAsync(s => s.SetProperty(r => r.BusTripId, (int?)null), ct);
            await db.VehicleLocations.Where(l => l.BusTripId == id).ExecuteUpdateAsync(s => s.SetProperty(l => l.BusTripId, (int?)null), ct);
            db.BusTrips.Remove(trip); // employee assignments cascade
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }

        private async Task NotifyAssignmentAsync(int tripId, bool isNew, CancellationToken ct)
        {
            var t = await db.BusTrips.AsNoTracking().Where(x => x.Id == tripId)
                .Select(x => new { x.Id, x.StartTime, Plate = x.bus!.PlateNumber, x.BusDriverId, Employees = x.tripEmployees!.Select(a => a.EmployeeId).ToList() })
                .FirstAsync(ct);
            var verb = isNew ? "assigned" : "updated";
            var driverUsers = await db.Users.Where(u => u.BusDriverId != null && u.BusDriverId == t.BusDriverId && u.Id != me.UserId).Select(u => u.Id).ToListAsync(ct);
            await notifications.NotifyAsync(driverUsers, NotificationType.Assignment, $"Trip {verb}",
                $"Bus trip #{t.Id} with bus {t.Plate} starting {t.StartTime:yyyy-MM-dd HH:mm} UTC has been {verb}.", "/trips/bus/" + t.Id, "BusTrip", t.Id.ToString(), ct,
                NotificationText.Of(isNew ? "busTripAssigned" : "busTripUpdated", ("id", t.Id), ("plate", t.Plate), ("start", DateTime.SpecifyKind(t.StartTime, DateTimeKind.Utc))));
            var employeeUsers = await db.Users.Where(u => u.EmployeeId != null && t.Employees.Contains(u.EmployeeId.Value)).Select(u => u.Id).ToListAsync(ct);
            await notifications.NotifyAsync(employeeUsers, NotificationType.Assignment, $"Transport {verb}",
                $"You are on bus {t.Plate} (trip #{t.Id}) starting {t.StartTime:yyyy-MM-dd HH:mm} UTC.", "/trips/bus/" + t.Id, "BusTrip", t.Id.ToString(), ct,
                NotificationText.Of(isNew ? "transportAssigned" : "transportUpdated", ("id", t.Id), ("plate", t.Plate), ("start", DateTime.SpecifyKind(t.StartTime, DateTimeKind.Utc))));
        }

        internal static void ValidatePoint(double? lat, double? lng, string name)
        {
            if (lat.HasValue != lng.HasValue) throw new BadRequestException($"Provide both {name} latitude and longitude, or neither.");
        }
    }

    public interface ITruckTripService
    {
        Task<PagedResult<TruckTripDto>> ListAsync(TripQuery q, CancellationToken ct = default);
        Task<TruckTripDto> GetAsync(int id, CancellationToken ct = default);
        Task<TruckTripDto> CreateAsync(TruckTripRequest req, CancellationToken ct = default);
        Task<TruckTripDto> UpdateAsync(int id, TruckTripRequest req, CancellationToken ct = default);
        Task<TruckTripDto> UpdateStatusAsync(int id, TripStatusRequest req, CancellationToken ct = default);
        Task DeleteAsync(int id, CancellationToken ct = default);
        IQueryable<TruckTrip> Visible();
    }

    public sealed class TruckTripService(AppDbContext db, ICurrentUser me, INotificationService notifications, BusinessClock clock) : ITruckTripService
    {
        internal static Expression<Func<TruckTrip, TruckTripDto>> ToDto(AppDbContext db) => t => new TruckTripDto(
            t.Id, "DEL-" + t.Id.ToString(), t.TripDate, t.StartTime, t.EndTime, t.TripStatus, t.StatusNote, t.CargoDescription,
            t.OriginLatitude != null && t.OriginLongitude != null ? new GeoPoint(t.OriginLatitude.Value, t.OriginLongitude.Value, t.OriginName) : null,
            t.DestinationLatitude != null && t.DestinationLongitude != null ? new GeoPoint(t.DestinationLatitude.Value, t.DestinationLongitude.Value, t.DestinationName) : null,
            t.ActualStartTime, t.ActualEndTime, t.TruckId, t.truck!.PlateNumber, t.truck.CompanyId,
            t.TruckDriverId, t.truckDriver != null ? t.truckDriver.Name : null,
            db.Users.Where(u => u.TruckDriverId != null && u.TruckDriverId == t.TruckDriverId).Select(u => u.Id).FirstOrDefault());

        public IQueryable<TruckTrip> Visible()
        {
            var q = db.TruckTrips.AsNoTracking().AsQueryable();
            if (me.IsAdmin) return q;
            if (me.IsSupervisor) return q.Where(t => t.truck!.CompanyId == me.CompanyId);
            if (me.TruckDriverId is { } d) return q.Where(t => t.TruckDriverId == d);
            throw new ForbiddenException();
        }

        public async Task<PagedResult<TruckTripDto>> ListAsync(TripQuery q, CancellationToken ct = default)
        {
            var query = Visible();
            if (q.CompanyId.HasValue) query = query.Where(t => t.truck!.CompanyId == q.CompanyId);
            if (q.VehicleId.HasValue) query = query.Where(t => t.TruckId == q.VehicleId);
            if (q.DriverId.HasValue) query = query.Where(t => t.TruckDriverId == q.DriverId);
            if (q.Status.HasValue) query = query.Where(t => t.TripStatus == q.Status);
            if (q.From.HasValue) { var f = TripRules.Utc(q.From.Value); query = query.Where(t => t.EndTime >= f); }
            if (q.To.HasValue) { var to = TripRules.Utc(q.To.Value); query = query.Where(t => t.StartTime <= to); }
            if (!string.IsNullOrWhiteSpace(q.Search))
                query = query.Where(t => t.truck!.PlateNumber.Contains(q.Search) || (t.DestinationName != null && t.DestinationName.Contains(q.Search))
                    || (t.CargoDescription != null && t.CargoDescription.Contains(q.Search)) || (t.truckDriver != null && t.truckDriver.Name.Contains(q.Search)));
            var sorts = QueryableExtensions.Sorts<TruckTrip>(("startTime", t => t.StartTime), ("status", t => t.TripStatus), ("id", t => t.Id));
            return await query.ApplySort(q, sorts, "startTime", defaultDescending: true).ToPagedAsync(q, ToDto(db), ct);
        }

        public async Task<TruckTripDto> GetAsync(int id, CancellationToken ct = default)
            => await Visible().Where(t => t.Id == id).Select(ToDto(db)).FirstOrDefaultAsync(ct) ?? throw new NotFoundException("Trip not found.");

        public async Task<TruckTripDto> CreateAsync(TruckTripRequest req, CancellationToken ct = default)
        {
            var trip = new TruckTrip();
            await ApplyAsync(trip, req, ct);
            db.TruckTrips.Add(trip);
            await db.SaveChangesAsync(ct);
            await NotifyDriverAsync(trip, "assigned", ct);
            return await GetAsync(trip.Id, ct);
        }

        public async Task<TruckTripDto> UpdateAsync(int id, TruckTripRequest req, CancellationToken ct = default)
        {
            var trip = await db.TruckTrips.Include(t => t.truck).FirstOrDefaultAsync(t => t.Id == id, ct) ?? throw new NotFoundException("Trip not found.");
            me.EnsureCompany(trip.truck!.CompanyId);
            if (trip.TripStatus is TripStatus.Completed or TripStatus.Cancelled) throw new BadRequestException("Completed or cancelled trips cannot be edited.");
            await ApplyAsync(trip, req, ct);
            await db.SaveChangesAsync(ct);
            await NotifyDriverAsync(trip, "updated", ct);
            return await GetAsync(id, ct);
        }

        private async Task ApplyAsync(TruckTrip trip, TruckTripRequest req, CancellationToken ct)
        {
            TripRules.ValidateTimes(req.StartTime, req.EndTime);
            var start = TripRules.Utc(req.StartTime!.Value);
            var end = TripRules.Utc(req.EndTime!.Value);
            BusTripService.ValidatePoint(req.OriginLatitude, req.OriginLongitude, "origin");
            BusTripService.ValidatePoint(req.DestinationLatitude, req.DestinationLongitude, "destination");

            var truck = await db.Trucks.Include(b => b.truckDrivers).FirstOrDefaultAsync(b => b.Id == req.TruckId, ct) ?? throw new BadRequestException("Truck not found.");
            me.EnsureCompany(truck.CompanyId);
            if (!truck.Status) throw new BadRequestException("The selected truck is not active.");
            if (trip.Id != 0 && trip.truck is not null && trip.truck.CompanyId != truck.CompanyId) throw new BadRequestException("A trip cannot be moved to another company's truck.");
            if (req.TruckDriverId.HasValue)
            {
                var driver = await db.TruckDrivers.FirstOrDefaultAsync(d => d.Id == req.TruckDriverId, ct) ?? throw new BadRequestException("Driver not found.");
                if (driver.CompanyId != truck.CompanyId) throw new BadRequestException("The driver belongs to another company.");
                TripRules.EnsureAssignedDriver("TruckDriverId", "truck", truck.PlateNumber, driver.Id, driver.Name, truck.truckDrivers!.Select(d => (d.Id, d.Name)));
                if (!driver.Status) throw new BadRequestException("The selected driver is not active.");
                if (await db.TruckTrips.AnyAsync(t => t.Id != trip.Id && t.TruckDriverId == driver.Id && TripRules.Open.Contains(t.TripStatus) && t.StartTime < end && t.EndTime > start, ct))
                    throw new ConflictException("The driver already has a trip in this time window.");
            }
            if (await db.TruckTrips.AnyAsync(t => t.Id != trip.Id && t.TruckId == truck.Id && TripRules.Open.Contains(t.TripStatus) && t.StartTime < end && t.EndTime > start, ct))
                throw new ConflictException("The truck already has a trip in this time window.");

            trip.TruckId = truck.Id;
            trip.TruckDriverId = req.TruckDriverId;
            trip.StartTime = start;
            trip.EndTime = end;
            trip.TripDate = clock.LocalDate(start).ToDateTime(TimeOnly.MinValue); // local business date
            trip.CargoDescription = req.CargoDescription?.Trim();
            trip.OriginName = req.OriginName?.Trim();
            trip.OriginLatitude = req.OriginLatitude;
            trip.OriginLongitude = req.OriginLongitude;
            trip.DestinationName = req.DestinationName?.Trim();
            trip.DestinationLatitude = req.DestinationLatitude;
            trip.DestinationLongitude = req.DestinationLongitude;
            trip.Status = trip.TripStatus != TripStatus.Cancelled;
        }

        public async Task<TruckTripDto> UpdateStatusAsync(int id, TripStatusRequest req, CancellationToken ct = default)
        {
            var trip = await db.TruckTrips.Include(t => t.truck).FirstOrDefaultAsync(t => t.Id == id, ct) ?? throw new NotFoundException("Trip not found.");
            var isDriver = me.TruckDriverId.HasValue && trip.TruckDriverId == me.TruckDriverId;
            if (!isDriver) { if (!me.IsManager) throw new ForbiddenException(); me.EnsureCompany(trip.truck!.CompanyId); }
            var to = req.Status!.Value;
            if (isDriver && !me.IsManager && to == TripStatus.Cancelled) throw new ForbiddenException("Only supervisors or administrators can cancel trips.");
            if (!TripRules.CanTransition(trip.TripStatus, to)) throw new BadRequestException($"Cannot change trip status from {trip.TripStatus} to {to}.");
            var now = DateTime.UtcNow;
            if (to == TripStatus.InProgress && trip.ActualStartTime is null) trip.ActualStartTime = now;
            if (to == TripStatus.Completed) { trip.ActualEndTime = now; trip.ActualStartTime ??= now; }
            trip.TripStatus = to;
            trip.Status = to != TripStatus.Cancelled;
            trip.StatusNote = req.Note?.Trim();
            await db.SaveChangesAsync(ct);

            var title = $"Delivery DEL-{trip.Id}: {to}";
            var msg = $"Truck {trip.truck!.PlateNumber} trip to {trip.DestinationName ?? "destination"} is now {to}." + (string.IsNullOrWhiteSpace(req.Note) ? "" : $" Note: {req.Note!.Trim()}");
            await notifications.NotifyManagersAsync(trip.truck.CompanyId, NotificationType.Trip, title, msg, "/trips/truck/" + id, "TruckTrip", id.ToString(), me.UserId, ct,
                NotificationText.Of("deliveryStatus", ("id", trip.Id), ("plate", trip.truck.PlateNumber), ("destination", trip.DestinationName), ("tripStatus", to), ("note", req.Note?.Trim())));
            if (!isDriver) await NotifyDriverAsync(trip, $"set to {to}", ct, NotificationText.Of("deliveryStatusSet", ("id", trip.Id), ("destination", trip.DestinationName), ("tripStatus", to)));
            return await GetAsync(id, ct);
        }

        public async Task DeleteAsync(int id, CancellationToken ct = default)
        {
            var trip = await db.TruckTrips.Include(t => t.truck).FirstOrDefaultAsync(t => t.Id == id, ct) ?? throw new NotFoundException("Trip not found.");
            me.EnsureCompany(trip.truck!.CompanyId);
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            await db.Reports.Where(r => r.TruckTripId == id).ExecuteUpdateAsync(s => s.SetProperty(r => r.TruckTripId, (int?)null), ct);
            await db.VehicleLocations.Where(l => l.TruckTripId == id).ExecuteUpdateAsync(s => s.SetProperty(l => l.TruckTripId, (int?)null), ct);
            db.TruckTrips.Remove(trip);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }

        private async Task NotifyDriverAsync(TruckTrip trip, string verb, CancellationToken ct, NotificationText? text = null)
        {
            text ??= NotificationText.Of(verb == "assigned" ? "deliveryAssigned" : "deliveryUpdated",
                ("id", trip.Id), ("destination", trip.DestinationName), ("start", DateTime.SpecifyKind(trip.StartTime, DateTimeKind.Utc)));
            if (trip.TruckDriverId is null) return;
            var users = await db.Users.Where(u => u.TruckDriverId == trip.TruckDriverId && u.Id != me.UserId).Select(u => u.Id).ToListAsync(ct);
            await notifications.NotifyAsync(users, NotificationType.Assignment, $"Delivery {verb}",
                $"Delivery DEL-{trip.Id} to {trip.DestinationName ?? "destination"} starting {trip.StartTime:yyyy-MM-dd HH:mm} UTC has been {verb}.",
                "/trips/truck/" + trip.Id, "TruckTrip", trip.Id.ToString(), ct, text);
        }
    }
}
