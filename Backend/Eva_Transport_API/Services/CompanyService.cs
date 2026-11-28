using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Microsoft.EntityFrameworkCore;

namespace Eva_Transport_API.Services
{
    public interface ICompanyService
    {
        Task<PagedResult<CompanyDto>> ListAsync(CompanyQuery q, CancellationToken ct = default);
        Task<CompanyDto> GetAsync(int id, CancellationToken ct = default);
        Task<CompanyDto> CreateAsync(CompanyRequest req, CancellationToken ct = default);
        Task<CompanyDto> UpdateAsync(int id, CompanyRequest req, CancellationToken ct = default);
        Task DeleteAsync(int id, CancellationToken ct = default);
    }

    public sealed class CompanyService(AppDbContext db, ICurrentUser me, IFileStorage files, IUserStatusCache statusCache, ILogger<CompanyService> logger) : ICompanyService
    {
        private static readonly System.Linq.Expressions.Expression<Func<Company, CompanyDto>> ToDto = c =>
            new CompanyDto(c.Id, c.Name, c.Address, c.Phone, c.Email, c.IsActive, c.CreatedAt,
                c.employees!.Count(), c.buses!.Count(), c.trucks!.Count());

        public async Task<PagedResult<CompanyDto>> ListAsync(CompanyQuery q, CancellationToken ct = default)
        {
            var query = db.Companies.AsNoTracking().AsQueryable();
            if (!me.IsAdmin) query = query.Where(c => c.Id == me.CompanyId);
            if (q.IsActive.HasValue) query = query.Where(c => c.IsActive == q.IsActive);
            if (!string.IsNullOrWhiteSpace(q.Search)) query = query.Where(c => c.Name.Contains(q.Search) || c.Address.Contains(q.Search));
            var sorts = QueryableExtensions.Sorts<Company>(("name", c => c.Name), ("createdAt", c => c.CreatedAt), ("id", c => c.Id));
            return await query.ApplySort(q, sorts, "name").ToPagedAsync(q, ToDto, ct);
        }

        public async Task<CompanyDto> GetAsync(int id, CancellationToken ct = default)
        {
            me.EnsureCompany(id);
            return await db.Companies.AsNoTracking().Where(c => c.Id == id).Select(ToDto).FirstOrDefaultAsync(ct) ?? throw new NotFoundException("Company not found.");
        }

        public async Task<CompanyDto> CreateAsync(CompanyRequest req, CancellationToken ct = default)
        {
            var name = req.Name.Trim();
            if (await db.Companies.AnyAsync(c => c.Name == name, ct)) throw new ConflictException("A company with this name already exists.");
            var c = new Company { Name = name, Address = req.Address.Trim(), Phone = req.Phone.Trim(), Email = req.Email?.Trim(), IsActive = req.IsActive };
            db.Companies.Add(c);
            await db.SaveChangesAsync(ct);
            return await GetAsync(c.Id, ct);
        }

        public async Task<CompanyDto> UpdateAsync(int id, CompanyRequest req, CancellationToken ct = default)
        {
            var c = await db.Companies.FindAsync([id], ct) ?? throw new NotFoundException("Company not found.");
            var name = req.Name.Trim();
            if (await db.Companies.AnyAsync(x => x.Name == name && x.Id != id, ct)) throw new ConflictException("A company with this name already exists.");
            c.Name = name; c.Address = req.Address.Trim(); c.Phone = req.Phone.Trim(); c.Email = req.Email?.Trim(); c.IsActive = req.IsActive;
            await db.SaveChangesAsync(ct);
            return await GetAsync(id, ct);
        }

        /// <summary>
        /// Deletes a company and all of its business data in one transaction, in dependency order.
        /// FKs from Companies are NO ACTION, so nothing can be removed implicitly by the database.
        /// </summary>
        public async Task DeleteAsync(int id, CancellationToken ct = default)
        {
            if (!await db.Companies.AnyAsync(c => c.Id == id, ct)) throw new NotFoundException("Company not found.");
            if (me.CompanyId == id) throw new BadRequestException("You cannot delete the company your own account belongs to.");

            var busIds = db.Buses.Where(b => b.CompanyId == id).Select(b => b.Id);
            var truckIds = db.Trucks.Where(t => t.CompanyId == id).Select(t => t.Id);
            var busTripIds = db.BusTrips.Where(t => busIds.Contains(t.BusId)).Select(t => t.Id);
            var truckTripIds = db.TruckTrips.Where(t => truckIds.Contains(t.TruckId)).Select(t => t.Id);
            var userIds = db.Users.Where(u => u.CompanyId == id).Select(u => u.Id);
            var reportIds = db.Reports.Where(r => r.CompanyId == id).Select(r => r.Id);
            var conversationIds = db.Conversations.Where(c => c.CompanyId == id).Select(c => c.Id);

            var userIdList = await userIds.ToListAsync(ct);
            var storedFiles = await db.Attachments.Where(a => reportIds.Contains(a.ReportId)).Select(a => a.StoredFileName).ToListAsync(ct);

            await using var tx = await db.Database.BeginTransactionAsync(ct);

            // Communication
            await db.Messages.Where(m => conversationIds.Contains(m.ConversationId) || userIds.Contains(m.SenderUserId)).ExecuteDeleteAsync(ct);
            await db.ConversationParticipants.Where(p => conversationIds.Contains(p.ConversationId) || userIds.Contains(p.UserId)).ExecuteDeleteAsync(ct);
            await db.Conversations.Where(c => c.CompanyId == id || userIds.Contains(c.CreatedByUserId)).ExecuteDeleteAsync(ct);

            // Reports and maintenance (history + attachments cascade from Reports)
            await db.BusReports.Where(m => busIds.Contains(m.BusId) || (m.ReportId != null && reportIds.Contains(m.ReportId.Value))).ExecuteDeleteAsync(ct);
            await db.TruckReports.Where(m => truckIds.Contains(m.TruckId) || (m.ReportId != null && reportIds.Contains(m.ReportId.Value))).ExecuteDeleteAsync(ct);
            await db.ReportHistory.Where(h => reportIds.Contains(h.ReportId)).ExecuteDeleteAsync(ct);
            await db.Attachments.Where(a => reportIds.Contains(a.ReportId)).ExecuteDeleteAsync(ct);
            await db.Reports.Where(r => r.CompanyId == id).ExecuteDeleteAsync(ct);

            // Tracking and trips
            await db.VehicleLocations.Where(l => (l.BusId != null && busIds.Contains(l.BusId.Value)) || (l.TruckId != null && truckIds.Contains(l.TruckId.Value))).ExecuteDeleteAsync(ct);
            await db.BusTripEmployees.Where(x => busTripIds.Contains(x.BusTripId)).ExecuteDeleteAsync(ct);
            await db.BusTrips.Where(t => busIds.Contains(t.BusId)).ExecuteDeleteAsync(ct);
            await db.TruckTrips.Where(t => truckIds.Contains(t.TruckId)).ExecuteDeleteAsync(ct);

            // Accounts (tokens, invitations, notifications, roles, claims cascade from AspNetUsers)
            await db.AccountInvitations.Where(i => i.CreatedByUserId != null && userIds.Contains(i.CreatedByUserId)).ExecuteUpdateAsync(s => s.SetProperty(i => i.CreatedByUserId, (string?)null), ct);
            await db.Users.Where(u => u.CompanyId == id).ExecuteDeleteAsync(ct);

            // Fleet and people (join tables BusBusDriver/TruckTruckDriver cascade)
            await db.Buses.Where(b => b.CompanyId == id).ExecuteDeleteAsync(ct);
            await db.Trucks.Where(t => t.CompanyId == id).ExecuteDeleteAsync(ct);
            await db.BusDrivers.Where(d => d.CompanyId == id).ExecuteDeleteAsync(ct);
            await db.TruckDrivers.Where(d => d.CompanyId == id).ExecuteDeleteAsync(ct);
            await db.BusTripEmployees.Where(x => db.Employees.Any(e => e.Id == x.EmployeeId && e.CompanyId == id)).ExecuteDeleteAsync(ct);
            await db.Employees.Where(e => e.CompanyId == id).ExecuteDeleteAsync(ct);

            await db.Companies.Where(c => c.Id == id).ExecuteDeleteAsync(ct);
            await tx.CommitAsync(ct);

            foreach (var f in storedFiles) files.TryDelete(f);
            foreach (var u in userIdList) statusCache.Invalidate(u); // deleted accounts lose access immediately
            logger.LogWarning("Company {CompanyId} and all dependent data deleted by {UserId}", id, me.UserId);
        }
    }

    public interface IEmployeeService
    {
        Task<PagedResult<EmployeeDto>> ListAsync(EmployeeQuery q, CancellationToken ct = default);
        Task<EmployeeDto> GetAsync(int id, CancellationToken ct = default);
        Task<EmployeeDto> CreateAsync(EmployeeRequest req, CancellationToken ct = default);
        Task<EmployeeDto> UpdateAsync(int id, EmployeeRequest req, CancellationToken ct = default);
        Task DeleteAsync(int id, CancellationToken ct = default);
    }

    public sealed class EmployeeService(AppDbContext db, ICurrentUser me, IUserService accounts) : IEmployeeService
    {
        private System.Linq.Expressions.Expression<Func<Employee, EmployeeDto>> ToDto => e =>
            new EmployeeDto(e.Id, e.Name, e.Phone, e.Email, e.Department, e.IsActive, e.PickupLocation, e.PickupLatitude, e.PickupLongitude,
                e.CompanyId, e.company != null ? e.company.Name : null, db.Users.Any(u => u.EmployeeId == e.Id),
                db.Users.Where(u => u.EmployeeId == e.Id).Select(u => u.Id).FirstOrDefault());

        /// <summary>Employees visible to the caller.</summary>
        private IQueryable<Employee> Visible()
        {
            var q = db.Employees.AsNoTracking().AsQueryable();
            if (me.IsAdmin) return q;
            if (me.IsSupervisor) return q.Where(e => e.CompanyId == me.CompanyId);
            if (me.BusDriverId is { } driverId)
                return q.Where(e => e.CompanyId == me.CompanyId && e.tripAssignments!.Any(a => a.busTrip!.BusDriverId == driverId));
            if (me.EmployeeId is { } empId) return q.Where(e => e.Id == empId);
            return q.Where(_ => false);
        }

        public async Task<PagedResult<EmployeeDto>> ListAsync(EmployeeQuery q, CancellationToken ct = default)
        {
            var query = Visible();
            if (q.CompanyId.HasValue) query = query.Where(e => e.CompanyId == q.CompanyId);
            if (q.IsActive.HasValue) query = query.Where(e => e.IsActive == q.IsActive);
            if (!string.IsNullOrWhiteSpace(q.Department)) query = query.Where(e => e.Department == q.Department);
            if (!string.IsNullOrWhiteSpace(q.Search))
                query = query.Where(e => e.Name.Contains(q.Search) || e.Phone.Contains(q.Search) || e.PickupLocation.Contains(q.Search) || (e.Email != null && e.Email.Contains(q.Search)));
            var sorts = QueryableExtensions.Sorts<Employee>(("name", e => e.Name), ("id", e => e.Id), ("department", e => e.Department), ("pickupLocation", e => e.PickupLocation));
            return await query.ApplySort(q, sorts, "name").ToPagedAsync(q, ToDto, ct);
        }

        public async Task<EmployeeDto> GetAsync(int id, CancellationToken ct = default)
            => await Visible().Where(e => e.Id == id).Select(ToDto).FirstOrDefaultAsync(ct) ?? throw new NotFoundException("Employee not found.");

        /// <summary>Every new employee gets a login: the account service creates both in one transaction.</summary>
        public async Task<EmployeeDto> CreateAsync(EmployeeRequest req, CancellationToken ct = default)
        {
            if (string.IsNullOrWhiteSpace(req.Email)) throw new FieldException("Email", "An email (the login) is required for new employees.");
            if (string.IsNullOrWhiteSpace(req.Password)) throw new FieldException("Password", "A password is required for new employees.");
            var account = await accounts.CreateAsync(ToAccount(req, req.CompanyId), ct);
            return await GetAsync(account.EmployeeId!.Value, ct);
        }

        private static AccountRequest ToAccount(EmployeeRequest r, int? companyId) => new()
        {
            Role = Roles.Employee, FullName = r.Name, Email = r.Email ?? "", Password = r.Password, PhoneNumber = r.Phone,
            CompanyId = companyId, IsActive = r.IsActive, Department = r.Department,
            PickupLocation = r.PickupLocation, PickupLatitude = r.PickupLatitude, PickupLongitude = r.PickupLongitude
        };

        public async Task<EmployeeDto> UpdateAsync(int id, EmployeeRequest req, CancellationToken ct = default)
        {
            var e = await db.Employees.FindAsync([id], ct) ?? throw new NotFoundException("Employee not found.");
            me.EnsureCompany(e.CompanyId);
            // Employees with a login are edited through their account (name, phone, email, pickup, active – all in one place).
            if (await accounts.UserIdForRecordAsync(Roles.Employee, id, ct) is { } userId)
            {
                var current = await accounts.GetAsync(userId, ct);
                var update = ToAccount(req, req.CompanyId ?? e.CompanyId);
                if (string.IsNullOrWhiteSpace(update.Email)) update.Email = current.Email;
                await accounts.UpdateAsync(userId, update, ct);
                return await GetAsync(id, ct);
            }
            if (req.CompanyId.HasValue && req.CompanyId != e.CompanyId)
            {
                if (!me.IsAdmin) throw new ForbiddenException("You cannot move employees to another company.");
                if (await db.BusTripEmployees.AnyAsync(a => a.EmployeeId == id, ct) || await db.Users.AnyAsync(u => u.EmployeeId == id, ct))
                    throw new ConflictException("Employees with trips or a linked account cannot be moved to another company.");
                if (!await db.Companies.AnyAsync(c => c.Id == req.CompanyId, ct)) throw new BadRequestException("Company not found.");
                e.CompanyId = req.CompanyId.Value;
            }
            Apply(e, req);
            await db.SaveChangesAsync(ct);
            return await GetAsync(id, ct);
        }

        public async Task DeleteAsync(int id, CancellationToken ct = default)
        {
            var e = await db.Employees.FindAsync([id], ct) ?? throw new NotFoundException("Employee not found.");
            me.EnsureCompany(e.CompanyId);
            // Deleting an employee also deletes their login (blocked with 409 if the account has history).
            if (await accounts.UserIdForRecordAsync(Roles.Employee, id, ct) is { } userId) { await accounts.DeleteAsync(userId, ct); return; }
            db.Employees.Remove(e); // trip assignments cascade
            await db.SaveChangesAsync(ct);
        }

        private static void Apply(Employee e, EmployeeRequest r)
        {
            if (r.PickupLatitude.HasValue != r.PickupLongitude.HasValue) throw new BadRequestException("Provide both pickup latitude and longitude, or neither.");
            e.Name = r.Name.Trim(); e.Phone = r.Phone.Trim(); e.Email = r.Email?.Trim(); e.Department = r.Department?.Trim();
            e.IsActive = r.IsActive; e.PickupLocation = r.PickupLocation.Trim();
            e.PickupLatitude = r.PickupLatitude; e.PickupLongitude = r.PickupLongitude;
        }
    }
}
