using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Models.AboutBus;
using Eva_Transport_API.Models.AboutTruck;
using Microsoft.EntityFrameworkCore;

namespace Eva_Transport_API.Services
{
    public interface IVehicleService
    {
        Task<PagedResult<VehicleDto>> ListAsync(VehicleType type, VehicleQuery q, CancellationToken ct = default);
        Task<VehicleDto> GetAsync(VehicleType type, int id, CancellationToken ct = default);
        Task<VehicleDto> CreateAsync(VehicleType type, VehicleRequest req, CancellationToken ct = default);
        Task<VehicleDto> UpdateAsync(VehicleType type, int id, VehicleRequest req, CancellationToken ct = default);
        Task DeleteAsync(VehicleType type, int id, CancellationToken ct = default);
    }

    public sealed class VehicleService(AppDbContext db, ICurrentUser me) : IVehicleService
    {
        private static readonly TripStatus[] Active = [TripStatus.InProgress, TripStatus.Delayed];

        internal static IQueryable<VehicleDto> ProjectBuses(IQueryable<Bus> q) => q.Select(b => new VehicleDto(
            b.Id, VehicleType.Bus, b.PlateNumber, b.Capacity, b.Status, b.Model, b.CompanyId, b.company != null ? b.company.Name : null,
            b.busDrivers!.Select(d => new DriverRef(d.Id, d.Name, d.Phone)).ToList(),
            b.LastLatitude, b.LastLongitude, b.LastSpeedKmh, b.LastHeading, b.LastLocationAt,
            b.busTrips!.Where(t => Active.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(t => (TripStatus?)t.TripStatus).FirstOrDefault(),
            b.busTrips!.Where(t => Active.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(t => (int?)t.Id).FirstOrDefault()));

        internal static IQueryable<VehicleDto> ProjectTrucks(IQueryable<Truck> q) => q.Select(b => new VehicleDto(
            b.Id, VehicleType.Truck, b.PlateNumber, b.Capacity, b.Status, b.Model, b.CompanyId, b.company != null ? b.company.Name : null,
            b.truckDrivers!.Select(d => new DriverRef(d.Id, d.Name, d.Phone)).ToList(),
            b.LastLatitude, b.LastLongitude, b.LastSpeedKmh, b.LastHeading, b.LastLocationAt,
            b.trucktrips!.Where(t => Active.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(t => (TripStatus?)t.TripStatus).FirstOrDefault(),
            b.trucktrips!.Where(t => Active.Contains(t.TripStatus)).OrderBy(t => t.StartTime).Select(t => (int?)t.Id).FirstOrDefault()));

        private IQueryable<Bus> VisibleBuses()
        {
            var q = db.Buses.AsNoTracking().AsQueryable();
            if (me.IsAdmin) return q;
            if (me.IsSupervisor) return q.Where(b => b.CompanyId == me.CompanyId);
            if (me.BusDriverId is { } d) return q.Where(b => b.busDrivers!.Any(x => x.Id == d) || b.busTrips!.Any(t => t.BusDriverId == d));
            throw new ForbiddenException();
        }

        private IQueryable<Truck> VisibleTrucks()
        {
            var q = db.Trucks.AsNoTracking().AsQueryable();
            if (me.IsAdmin) return q;
            if (me.IsSupervisor) return q.Where(b => b.CompanyId == me.CompanyId);
            if (me.TruckDriverId is { } d) return q.Where(b => b.truckDrivers!.Any(x => x.Id == d) || b.trucktrips!.Any(t => t.TruckDriverId == d));
            throw new ForbiddenException();
        }

        public async Task<PagedResult<VehicleDto>> ListAsync(VehicleType type, VehicleQuery q, CancellationToken ct = default)
        {
            if (type == VehicleType.Bus)
            {
                var query = VisibleBuses();
                if (q.CompanyId.HasValue) query = query.Where(b => b.CompanyId == q.CompanyId);
                if (q.IsActive.HasValue) query = query.Where(b => b.Status == q.IsActive);
                if (!string.IsNullOrWhiteSpace(q.Search)) query = query.Where(b => b.PlateNumber.Contains(q.Search) || (b.Model != null && b.Model.Contains(q.Search)));
                var sorts = QueryableExtensions.Sorts<Bus>(("plateNumber", b => b.PlateNumber), ("capacity", b => b.Capacity), ("id", b => b.Id), ("lastLocationAt", b => b.LastLocationAt));
                query = query.ApplySort(q, sorts, "plateNumber");
                var total = await query.CountAsync(ct);
                var items = await ProjectBuses(query.Skip((q.Page - 1) * q.PageSize).Take(q.PageSize)).ToListAsync(ct);
                return new PagedResult<VehicleDto>(items, q.Page, q.PageSize, total);
            }
            else
            {
                var query = VisibleTrucks();
                if (q.CompanyId.HasValue) query = query.Where(b => b.CompanyId == q.CompanyId);
                if (q.IsActive.HasValue) query = query.Where(b => b.Status == q.IsActive);
                if (!string.IsNullOrWhiteSpace(q.Search)) query = query.Where(b => b.PlateNumber.Contains(q.Search) || (b.Model != null && b.Model.Contains(q.Search)));
                var sorts = QueryableExtensions.Sorts<Truck>(("plateNumber", b => b.PlateNumber), ("capacity", b => b.Capacity), ("id", b => b.Id), ("lastLocationAt", b => b.LastLocationAt));
                query = query.ApplySort(q, sorts, "plateNumber");
                var total = await query.CountAsync(ct);
                var items = await ProjectTrucks(query.Skip((q.Page - 1) * q.PageSize).Take(q.PageSize)).ToListAsync(ct);
                return new PagedResult<VehicleDto>(items, q.Page, q.PageSize, total);
            }
        }

        public async Task<VehicleDto> GetAsync(VehicleType type, int id, CancellationToken ct = default)
        {
            var dto = type == VehicleType.Bus
                ? await ProjectBuses(VisibleBuses().Where(b => b.Id == id)).FirstOrDefaultAsync(ct)
                : await ProjectTrucks(VisibleTrucks().Where(b => b.Id == id)).FirstOrDefaultAsync(ct);
            return dto ?? throw new NotFoundException("Vehicle not found.");
        }

        public async Task<VehicleDto> CreateAsync(VehicleType type, VehicleRequest req, CancellationToken ct = default)
        {
            var companyId = me.RequireWriteCompany(req.CompanyId);
            if (!await db.Companies.AnyAsync(c => c.Id == companyId, ct)) throw new BadRequestException("Company not found.");
            ValidateCapacity(type, req.Capacity);
            var plate = NormalizePlate(req.PlateNumber);
            int id;
            if (type == VehicleType.Bus)
            {
                if (await db.Buses.AnyAsync(b => b.PlateNumber == plate, ct)) throw new ConflictException("A bus with this plate number already exists.");
                var drivers = await LoadBusDrivers(req.DriverIds, companyId, ct);
                var bus = new Bus { PlateNumber = plate, Capacity = req.Capacity, Status = req.IsActive, Model = req.Model?.Trim(), CompanyId = companyId, busDrivers = drivers };
                db.Buses.Add(bus);
                await db.SaveChangesAsync(ct);
                id = bus.Id;
            }
            else
            {
                if (await db.Trucks.AnyAsync(b => b.PlateNumber == plate, ct)) throw new ConflictException("A truck with this plate number already exists.");
                var drivers = await LoadTruckDrivers(req.DriverIds, companyId, ct);
                var truck = new Truck { PlateNumber = plate, Capacity = req.Capacity, Status = req.IsActive, Model = req.Model?.Trim(), CompanyId = companyId, truckDrivers = drivers };
                db.Trucks.Add(truck);
                await db.SaveChangesAsync(ct);
                id = truck.Id;
            }
            return await GetAsync(type, id, ct);
        }

        public async Task<VehicleDto> UpdateAsync(VehicleType type, int id, VehicleRequest req, CancellationToken ct = default)
        {
            ValidateCapacity(type, req.Capacity);
            var plate = NormalizePlate(req.PlateNumber);
            if (type == VehicleType.Bus)
            {
                var bus = await db.Buses.Include(b => b.busDrivers).FirstOrDefaultAsync(b => b.Id == id, ct) ?? throw new NotFoundException("Bus not found.");
                me.EnsureCompany(bus.CompanyId);
                if (req.CompanyId.HasValue && req.CompanyId != bus.CompanyId) throw new BadRequestException("Vehicles cannot be moved between companies.");
                if (await db.Buses.AnyAsync(b => b.PlateNumber == plate && b.Id != id, ct)) throw new ConflictException("A bus with this plate number already exists.");
                bus.PlateNumber = plate; bus.Capacity = req.Capacity; bus.Status = req.IsActive; bus.Model = req.Model?.Trim();
                var drivers = await LoadBusDrivers(req.DriverIds, bus.CompanyId, ct);
                bus.busDrivers!.Clear();
                foreach (var d in drivers) bus.busDrivers.Add(d);
            }
            else
            {
                var truck = await db.Trucks.Include(b => b.truckDrivers).FirstOrDefaultAsync(b => b.Id == id, ct) ?? throw new NotFoundException("Truck not found.");
                me.EnsureCompany(truck.CompanyId);
                if (req.CompanyId.HasValue && req.CompanyId != truck.CompanyId) throw new BadRequestException("Vehicles cannot be moved between companies.");
                if (await db.Trucks.AnyAsync(b => b.PlateNumber == plate && b.Id != id, ct)) throw new ConflictException("A truck with this plate number already exists.");
                truck.PlateNumber = plate; truck.Capacity = req.Capacity; truck.Status = req.IsActive; truck.Model = req.Model?.Trim();
                var drivers = await LoadTruckDrivers(req.DriverIds, truck.CompanyId, ct);
                truck.truckDrivers!.Clear();
                foreach (var d in drivers) truck.truckDrivers.Add(d);
            }
            await db.SaveChangesAsync(ct);
            return await GetAsync(type, id, ct);
        }

        public async Task DeleteAsync(VehicleType type, int id, CancellationToken ct = default)
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            if (type == VehicleType.Bus)
            {
                var bus = await db.Buses.FirstOrDefaultAsync(b => b.Id == id, ct) ?? throw new NotFoundException("Bus not found.");
                me.EnsureCompany(bus.CompanyId);
                var tripIds = db.BusTrips.Where(t => t.BusId == id).Select(t => t.Id);
                // Reports are kept (history) but detached from the deleted vehicle and its trips.
                await db.Reports.Where(r => r.BusId == id || (r.BusTripId != null && tripIds.Contains(r.BusTripId.Value)))
                    .ExecuteUpdateAsync(s => s.SetProperty(r => r.BusId, (int?)null).SetProperty(r => r.BusTripId, (int?)null), ct);
                await db.VehicleLocations.Where(l => l.BusId == id).ExecuteDeleteAsync(ct);
                db.Buses.Remove(bus); // trips, trip employees, maintenance and driver links cascade
            }
            else
            {
                var truck = await db.Trucks.FirstOrDefaultAsync(b => b.Id == id, ct) ?? throw new NotFoundException("Truck not found.");
                me.EnsureCompany(truck.CompanyId);
                var tripIds = db.TruckTrips.Where(t => t.TruckId == id).Select(t => t.Id);
                await db.Reports.Where(r => r.TruckId == id || (r.TruckTripId != null && tripIds.Contains(r.TruckTripId.Value)))
                    .ExecuteUpdateAsync(s => s.SetProperty(r => r.TruckId, (int?)null).SetProperty(r => r.TruckTripId, (int?)null), ct);
                await db.VehicleLocations.Where(l => l.TruckId == id).ExecuteDeleteAsync(ct);
                db.Trucks.Remove(truck);
            }
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }

        private static void ValidateCapacity(VehicleType type, int capacity)
        {
            if (type == VehicleType.Bus && capacity is < 1 or > 200) throw new BadRequestException("Bus capacity must be between 1 and 200 seats.");
            if (type == VehicleType.Truck && capacity is < 1 or > 100000) throw new BadRequestException("Truck capacity must be between 1 and 100000 kg.");
        }

        private static string NormalizePlate(string plate) => plate.Trim().ToUpperInvariant();

        private async Task<List<BusDriver>> LoadBusDrivers(List<int> ids, int companyId, CancellationToken ct)
        {
            var distinct = ids.Distinct().ToList();
            var drivers = await db.BusDrivers.Where(d => distinct.Contains(d.Id)).ToListAsync(ct);
            if (drivers.Count != distinct.Count) throw new BadRequestException("One or more drivers were not found.");
            if (drivers.Any(d => d.CompanyId != companyId)) throw new BadRequestException("Drivers must belong to the same company as the vehicle.");
            return drivers;
        }

        private async Task<List<TruckDriver>> LoadTruckDrivers(List<int> ids, int companyId, CancellationToken ct)
        {
            var distinct = ids.Distinct().ToList();
            var drivers = await db.TruckDrivers.Where(d => distinct.Contains(d.Id)).ToListAsync(ct);
            if (drivers.Count != distinct.Count) throw new BadRequestException("One or more drivers were not found.");
            if (drivers.Any(d => d.CompanyId != companyId)) throw new BadRequestException("Drivers must belong to the same company as the vehicle.");
            return drivers;
        }
    }

    public interface IDriverService
    {
        Task<PagedResult<DriverDto>> ListAsync(VehicleType type, DriverQuery q, CancellationToken ct = default);
        Task<DriverDto> GetAsync(VehicleType type, int id, CancellationToken ct = default);
        Task<DriverDto> CreateAsync(VehicleType type, DriverRequest req, CancellationToken ct = default);
        Task<DriverDto> UpdateAsync(VehicleType type, int id, DriverRequest req, CancellationToken ct = default);
        Task DeleteAsync(VehicleType type, int id, CancellationToken ct = default);
    }

    public sealed class DriverService(AppDbContext db, ICurrentUser me) : IDriverService
    {
        internal static IQueryable<DriverDto> ProjectBus(IQueryable<BusDriver> q, AppDbContext db) => q.Select(d => new DriverDto(
            d.Id, d.Name, d.Type, d.LicenseNumber, d.Phone, d.Email, d.Status, d.CompanyId, d.company != null ? d.company.Name : null,
            d.buses!.Select(b => new VehicleRef(b.Id, b.PlateNumber)).ToList(), db.Users.Any(u => u.BusDriverId == d.Id)));

        internal static IQueryable<DriverDto> ProjectTruck(IQueryable<TruckDriver> q, AppDbContext db) => q.Select(d => new DriverDto(
            d.Id, d.Name, d.Type, d.LicenseNumber, d.Phone, d.Email, d.Status, d.CompanyId, d.company != null ? d.company.Name : null,
            d.trucks!.Select(b => new VehicleRef(b.Id, b.PlateNumber)).ToList(), db.Users.Any(u => u.TruckDriverId == d.Id)));

        private IQueryable<BusDriver> VisibleBus()
        {
            var q = db.BusDrivers.AsNoTracking().AsQueryable();
            if (me.IsAdmin) return q;
            if (me.IsSupervisor) return q.Where(d => d.CompanyId == me.CompanyId);
            if (me.BusDriverId is { } id) return q.Where(d => d.Id == id);
            throw new ForbiddenException();
        }

        private IQueryable<TruckDriver> VisibleTruck()
        {
            var q = db.TruckDrivers.AsNoTracking().AsQueryable();
            if (me.IsAdmin) return q;
            if (me.IsSupervisor) return q.Where(d => d.CompanyId == me.CompanyId);
            if (me.TruckDriverId is { } id) return q.Where(d => d.Id == id);
            throw new ForbiddenException();
        }

        public async Task<PagedResult<DriverDto>> ListAsync(VehicleType type, DriverQuery q, CancellationToken ct = default)
        {
            if (type == VehicleType.Bus)
            {
                var query = VisibleBus();
                if (q.CompanyId.HasValue) query = query.Where(d => d.CompanyId == q.CompanyId);
                if (q.IsActive.HasValue) query = query.Where(d => d.Status == q.IsActive);
                if (!string.IsNullOrWhiteSpace(q.Search)) query = query.Where(d => d.Name.Contains(q.Search) || d.LicenseNumber.Contains(q.Search) || d.Phone.Contains(q.Search));
                query = query.ApplySort(q, QueryableExtensions.Sorts<BusDriver>(("name", d => d.Name), ("licenseNumber", d => d.LicenseNumber), ("id", d => d.Id)), "name");
                var total = await query.CountAsync(ct);
                return new PagedResult<DriverDto>(await ProjectBus(query.Skip((q.Page - 1) * q.PageSize).Take(q.PageSize), db).ToListAsync(ct), q.Page, q.PageSize, total);
            }
            else
            {
                var query = VisibleTruck();
                if (q.CompanyId.HasValue) query = query.Where(d => d.CompanyId == q.CompanyId);
                if (q.IsActive.HasValue) query = query.Where(d => d.Status == q.IsActive);
                if (!string.IsNullOrWhiteSpace(q.Search)) query = query.Where(d => d.Name.Contains(q.Search) || d.LicenseNumber.Contains(q.Search) || d.Phone.Contains(q.Search));
                query = query.ApplySort(q, QueryableExtensions.Sorts<TruckDriver>(("name", d => d.Name), ("licenseNumber", d => d.LicenseNumber), ("id", d => d.Id)), "name");
                var total = await query.CountAsync(ct);
                return new PagedResult<DriverDto>(await ProjectTruck(query.Skip((q.Page - 1) * q.PageSize).Take(q.PageSize), db).ToListAsync(ct), q.Page, q.PageSize, total);
            }
        }

        public async Task<DriverDto> GetAsync(VehicleType type, int id, CancellationToken ct = default)
        {
            var dto = type == VehicleType.Bus
                ? await ProjectBus(VisibleBus().Where(d => d.Id == id), db).FirstOrDefaultAsync(ct)
                : await ProjectTruck(VisibleTruck().Where(d => d.Id == id), db).FirstOrDefaultAsync(ct);
            return dto ?? throw new NotFoundException("Driver not found.");
        }

        public async Task<DriverDto> CreateAsync(VehicleType type, DriverRequest req, CancellationToken ct = default)
        {
            var companyId = me.RequireWriteCompany(req.CompanyId);
            if (!await db.Companies.AnyAsync(c => c.Id == companyId, ct)) throw new BadRequestException("Company not found.");
            var license = req.LicenseNumber.Trim().ToUpperInvariant();
            int id;
            if (type == VehicleType.Bus)
            {
                if (await db.BusDrivers.AnyAsync(d => d.LicenseNumber == license, ct)) throw new ConflictException("A bus driver with this licence number already exists.");
                var d = new BusDriver { CompanyId = companyId, LicenseNumber = license };
                Apply(d, req);
                db.BusDrivers.Add(d);
                await db.SaveChangesAsync(ct);
                id = d.Id;
            }
            else
            {
                if (await db.TruckDrivers.AnyAsync(d => d.LicenseNumber == license, ct)) throw new ConflictException("A truck driver with this licence number already exists.");
                var d = new TruckDriver { CompanyId = companyId, LicenseNumber = license };
                Apply(d, req);
                db.TruckDrivers.Add(d);
                await db.SaveChangesAsync(ct);
                id = d.Id;
            }
            return await GetAsync(type, id, ct);
        }

        public async Task<DriverDto> UpdateAsync(VehicleType type, int id, DriverRequest req, CancellationToken ct = default)
        {
            var license = req.LicenseNumber.Trim().ToUpperInvariant();
            if (type == VehicleType.Bus)
            {
                var d = await db.BusDrivers.FindAsync([id], ct) ?? throw new NotFoundException("Driver not found.");
                me.EnsureCompany(d.CompanyId);
                if (req.CompanyId.HasValue && req.CompanyId != d.CompanyId) throw new BadRequestException("Drivers cannot be moved between companies.");
                if (await db.BusDrivers.AnyAsync(x => x.LicenseNumber == license && x.Id != id, ct)) throw new ConflictException("A bus driver with this licence number already exists.");
                d.LicenseNumber = license;
                Apply(d, req);
            }
            else
            {
                var d = await db.TruckDrivers.FindAsync([id], ct) ?? throw new NotFoundException("Driver not found.");
                me.EnsureCompany(d.CompanyId);
                if (req.CompanyId.HasValue && req.CompanyId != d.CompanyId) throw new BadRequestException("Drivers cannot be moved between companies.");
                if (await db.TruckDrivers.AnyAsync(x => x.LicenseNumber == license && x.Id != id, ct)) throw new ConflictException("A truck driver with this licence number already exists.");
                d.LicenseNumber = license;
                Apply(d, req);
            }
            await db.SaveChangesAsync(ct);
            return await GetAsync(type, id, ct);
        }

        public async Task DeleteAsync(VehicleType type, int id, CancellationToken ct = default)
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            if (type == VehicleType.Bus)
            {
                var d = await db.BusDrivers.FindAsync([id], ct) ?? throw new NotFoundException("Driver not found.");
                me.EnsureCompany(d.CompanyId);
                if (await db.Users.AnyAsync(u => u.BusDriverId == id, ct)) throw new ConflictException("This driver is linked to a user account. Delete or relink the account first.");
                await db.BusTrips.Where(t => t.BusDriverId == id).ExecuteUpdateAsync(s => s.SetProperty(t => t.BusDriverId, (int?)null), ct);
                db.BusDrivers.Remove(d);
            }
            else
            {
                var d = await db.TruckDrivers.FindAsync([id], ct) ?? throw new NotFoundException("Driver not found.");
                me.EnsureCompany(d.CompanyId);
                if (await db.Users.AnyAsync(u => u.TruckDriverId == id, ct)) throw new ConflictException("This driver is linked to a user account. Delete or relink the account first.");
                await db.TruckTrips.Where(t => t.TruckDriverId == id).ExecuteUpdateAsync(s => s.SetProperty(t => t.TruckDriverId, (int?)null), ct);
                db.TruckDrivers.Remove(d);
            }
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }

        private static void Apply(BusDriver d, DriverRequest r)
        { d.Name = r.Name.Trim(); d.Type = r.Type.Trim(); d.Phone = r.Phone.Trim(); d.Email = r.Email?.Trim(); d.Status = r.IsActive; }

        private static void Apply(TruckDriver d, DriverRequest r)
        { d.Name = r.Name.Trim(); d.Type = r.Type.Trim(); d.Phone = r.Phone.Trim(); d.Email = r.Email?.Trim(); d.Status = r.IsActive; }
    }
}
