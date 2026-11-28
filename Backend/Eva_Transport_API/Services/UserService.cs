using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Models.AboutBus;
using Eva_Transport_API.Models.AboutTruck;
using Eva_Transport_API.Models.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Eva_Transport_API.Services
{
    public interface IUserService
    {
        Task<PagedResult<UserDto>> ListAsync(UserQuery q, CancellationToken ct = default);
        Task<AccountDto> GetAsync(string id, CancellationToken ct = default);
        Task<AccountDto> CreateAsync(AccountRequest req, CancellationToken ct = default);
        Task<AccountDto> UpdateAsync(string id, AccountRequest req, CancellationToken ct = default);
        Task<AccountDto> SetActiveAsync(string id, bool active, CancellationToken ct = default);
        Task ResetPasswordAsync(string id, string newPassword, CancellationToken ct = default);
        Task<AccountDto> CreateLoginForRecordAsync(string role, int recordId, CreateLoginRequest req, CancellationToken ct = default);
        Task DeleteAsync(string id, CancellationToken ct = default);
        Task<IReadOnlyList<ContactDto>> ContactsAsync(string? search, CancellationToken ct = default);
        Task<string?> UserIdForRecordAsync(string role, int recordId, CancellationToken ct = default);
        Task AssignVehicleAsync(string role, int driverId, int? vehicleId, bool reassign, CancellationToken ct = default);
    }

    /// <summary>
    /// Accounts. The administrator creates every account with an email + password; for non-admins the login, the
    /// Employee / BusDriver / TruckDriver record and the vehicle assignment are created together in ONE transaction.
    /// Employees → Add and Drivers → Add go through this same service.
    /// </summary>
    public sealed class UserService(
        AppDbContext db, UserManager<ApplicationUser> users, IAuthService auth, IAccountEmails emails,
        INotificationService notifications, IUserStatusCache statusCache, ICurrentUser me, ILogger<UserService> logger) : IUserService
    {
        // ───────────── Read ─────────────

        public async Task<PagedResult<UserDto>> ListAsync(UserQuery q, CancellationToken ct = default)
        {
            var query = db.Users.AsNoTracking().AsQueryable();
            if (q.CompanyId.HasValue) query = query.Where(u => u.CompanyId == q.CompanyId);
            if (q.IsActive.HasValue) query = query.Where(u => u.IsActive == q.IsActive);
            if (!string.IsNullOrWhiteSpace(q.Role))
                query = query.Where(u => db.UserRoles.Any(ur => ur.UserId == u.Id && db.Roles.Any(r => r.Id == ur.RoleId && r.Name == q.Role)));
            if (!string.IsNullOrWhiteSpace(q.Search))
                query = query.Where(u => u.FullName.Contains(q.Search) || u.Email!.Contains(q.Search));
            var sorts = QueryableExtensions.Sorts<ApplicationUser>(("name", u => u.FullName), ("email", u => u.Email), ("createdAt", u => u.CreatedAt), ("lastLoginAt", u => u.LastLoginAt));
            var sorted = query.ApplySort(q, sorts, "createdAt", defaultDescending: true);
            var total = await sorted.CountAsync(ct);
            var items = await (from u in sorted.Skip((q.Page - 1) * q.PageSize).Take(q.PageSize)
                               let role = (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id where ur.UserId == u.Id select r.Name).FirstOrDefault()
                               let mustChange = db.UserClaims.Any(c => c.UserId == u.Id && c.ClaimType == EvaClaims.MustChangePasswordUserClaim)
                               select new UserDto(u.Id, u.FullName, u.Email!, role ?? "", u.IsActive, u.CompanyId, u.company != null ? u.company.Name : null,
                                   u.EmployeeId, u.BusDriverId, u.TruckDriverId, u.PhoneNumber, u.CreatedAt, u.LastLoginAt, mustChange)).ToListAsync(ct);
            return new PagedResult<UserDto>(items, q.Page, q.PageSize, total);
        }

        public async Task<AccountDto> GetAsync(string id, CancellationToken ct = default)
        {
            var u = await db.Users.AsNoTracking().Include(x => x.company).FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException("User not found.");
            var role = (await users.GetRolesAsync(u)).FirstOrDefault() ?? string.Empty;
            var mustChange = await db.UserClaims.AnyAsync(c => c.UserId == id && c.ClaimType == EvaClaims.MustChangePasswordUserClaim, ct);
            Employee? e = u.EmployeeId is { } eid ? await db.Employees.AsNoTracking().FirstOrDefaultAsync(x => x.Id == eid, ct) : null;
            string? licenseType = null, licenseNumber = null, plate = null;
            int? vehicleId = null;
            if (u.BusDriverId is { } bid)
            {
                var d = await db.BusDrivers.AsNoTracking().Where(x => x.Id == bid)
                    .Select(x => new { x.Type, x.LicenseNumber, Bus = x.buses!.Select(b => new { b.Id, b.PlateNumber }).FirstOrDefault() }).FirstOrDefaultAsync(ct);
                (licenseType, licenseNumber, vehicleId, plate) = (d?.Type, d?.LicenseNumber, d?.Bus?.Id, d?.Bus?.PlateNumber);
            }
            else if (u.TruckDriverId is { } tid)
            {
                var d = await db.TruckDrivers.AsNoTracking().Where(x => x.Id == tid)
                    .Select(x => new { x.Type, x.LicenseNumber, Truck = x.trucks!.Select(b => new { b.Id, b.PlateNumber }).FirstOrDefault() }).FirstOrDefaultAsync(ct);
                (licenseType, licenseNumber, vehicleId, plate) = (d?.Type, d?.LicenseNumber, d?.Truck?.Id, d?.Truck?.PlateNumber);
            }
            return new AccountDto(u.Id, u.FullName, u.Email ?? "", role, u.IsActive, mustChange, u.CompanyId, u.company?.Name, u.PhoneNumber, u.CreatedAt, u.LastLoginAt,
                u.EmployeeId, e?.Department, e?.PickupLocation, e?.PickupLatitude, e?.PickupLongitude,
                u.BusDriverId, u.TruckDriverId, licenseType, licenseNumber, vehicleId, plate);
        }

        public async Task<string?> UserIdForRecordAsync(string role, int recordId, CancellationToken ct = default) => role switch
        {
            Roles.Employee => await db.Users.Where(u => u.EmployeeId == recordId).Select(u => u.Id).FirstOrDefaultAsync(ct),
            Roles.BusDriver => await db.Users.Where(u => u.BusDriverId == recordId).Select(u => u.Id).FirstOrDefaultAsync(ct),
            Roles.TruckDriver => await db.Users.Where(u => u.TruckDriverId == recordId).Select(u => u.Id).FirstOrDefaultAsync(ct),
            _ => null
        };

        // ───────────── Create ─────────────

        public async Task<AccountDto> CreateAsync(AccountRequest req, CancellationToken ct = default)
        {
            var role = ValidateRole(req.Role);
            if (string.IsNullOrWhiteSpace(req.Password)) throw new FieldException("Password", "A password is required.");
            var email = req.Email.Trim();
            if (await users.FindByEmailAsync(email) is not null)
                throw new FieldException("Email", "An account with this email already exists.", StatusCodes.Status409Conflict);
            var companyId = await ResolveCompanyAsync(role, req.CompanyId, ct);
            ValidateRoleFields(role, req);

            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var user = new ApplicationUser
            {
                UserName = email, Email = email, EmailConfirmed = true, FullName = req.FullName.Trim(),
                PhoneNumber = Clean(req.PhoneNumber), CompanyId = companyId, IsActive = req.IsActive
            };
            ThrowOnError(await users.CreateAsync(user, req.Password));
            ThrowOnError(await users.AddToRoleAsync(user, role));
            // The administrator chose this password: the person must replace it at first sign-in.
            if (role != Roles.Admin)
                ThrowOnError(await users.AddClaimAsync(user, new Claim(EvaClaims.MustChangePasswordUserClaim, "true")));
            await UpsertRecordAsync(user, role, req, ct);
            ThrowOnError(await users.UpdateAsync(user));
            await tx.CommitAsync(ct);

            logger.LogInformation("Account {UserId} ({Role}) created by {AdminId}", user.Id, role, me.UserId);
            return await GetAsync(user.Id, ct);
        }

        /// <summary>Gives an existing record (created before logins were mandatory) its login.</summary>
        public async Task<AccountDto> CreateLoginForRecordAsync(string role, int recordId, CreateLoginRequest req, CancellationToken ct = default)
        {
            if (await UserIdForRecordAsync(role, recordId, ct) is not null) throw new ConflictException("This record already has a login.");
            var email = req.Email.Trim();
            if (await users.FindByEmailAsync(email) is not null)
                throw new FieldException("Email", "An account with this email already exists.", StatusCodes.Status409Conflict);
            (string Name, string Phone, int CompanyId, bool Active) rec = role switch
            {
                Roles.Employee => await db.Employees.Where(x => x.Id == recordId).Select(x => new ValueTuple<string, string, int, bool>(x.Name, x.Phone, x.CompanyId, x.IsActive)).FirstOrDefaultAsync(ct),
                Roles.BusDriver => await db.BusDrivers.Where(x => x.Id == recordId).Select(x => new ValueTuple<string, string, int, bool>(x.Name, x.Phone, x.CompanyId, x.Status)).FirstOrDefaultAsync(ct),
                Roles.TruckDriver => await db.TruckDrivers.Where(x => x.Id == recordId).Select(x => new ValueTuple<string, string, int, bool>(x.Name, x.Phone, x.CompanyId, x.Status)).FirstOrDefaultAsync(ct),
                _ => throw new BadRequestException("Unknown role.")
            };
            if (rec.Name is null) throw new NotFoundException("Record not found.");

            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var user = new ApplicationUser
            {
                UserName = email, Email = email, EmailConfirmed = true, FullName = rec.Name, PhoneNumber = rec.Phone,
                CompanyId = rec.CompanyId, IsActive = rec.Active,
                EmployeeId = role == Roles.Employee ? recordId : null,
                BusDriverId = role == Roles.BusDriver ? recordId : null,
                TruckDriverId = role == Roles.TruckDriver ? recordId : null,
            };
            ThrowOnError(await users.CreateAsync(user, req.Password));
            ThrowOnError(await users.AddToRoleAsync(user, role));
            ThrowOnError(await users.AddClaimAsync(user, new Claim(EvaClaims.MustChangePasswordUserClaim, "true")));
            switch (role)
            {
                case Roles.Employee: await db.Employees.Where(x => x.Id == recordId).ExecuteUpdateAsync(s => s.SetProperty(x => x.Email, email), ct); break;
                case Roles.BusDriver: await db.BusDrivers.Where(x => x.Id == recordId).ExecuteUpdateAsync(s => s.SetProperty(x => x.Email, email), ct); break;
                case Roles.TruckDriver: await db.TruckDrivers.Where(x => x.Id == recordId).ExecuteUpdateAsync(s => s.SetProperty(x => x.Email, email), ct); break;
            }
            await tx.CommitAsync(ct);
            return await GetAsync(user.Id, ct);
        }

        // ───────────── Update ─────────────

        public async Task<AccountDto> UpdateAsync(string id, AccountRequest req, CancellationToken ct = default)
        {
            var user = await users.FindByIdAsync(id) ?? throw new NotFoundException("User not found.");
            var role = (await users.GetRolesAsync(user)).FirstOrDefault() ?? "";
            if (!string.Equals(req.Role, role, StringComparison.OrdinalIgnoreCase))
                throw new FieldException("Role", "The role of an account cannot be changed. Create a new account instead.");
            if (role == Roles.Supervisor) throw new BadRequestException("Legacy Supervisor accounts cannot be edited. Create an Admin account instead.");
            if (id == me.UserId && !req.IsActive) throw new FieldException("IsActive", "You cannot deactivate your own account.");
            if (role != Roles.Admin && req.CompanyId.HasValue && req.CompanyId != user.CompanyId)
                throw new FieldException("CompanyId", "The company of an employee or driver cannot be changed.");
            var companyId = role == Roles.Admin ? await ResolveCompanyAsync(role, req.CompanyId, ct) : user.CompanyId;
            ValidateRoleFields(role, req);

            var email = req.Email.Trim();
            var emailChanged = !string.Equals(email, user.Email, StringComparison.OrdinalIgnoreCase);
            if (emailChanged && await users.FindByEmailAsync(email) is { } other && other.Id != id)
                throw new FieldException("Email", "An account with this email already exists.", StatusCodes.Status409Conflict);
            var deactivating = user.IsActive && !req.IsActive;

            await using var tx = await db.Database.BeginTransactionAsync(ct);
            if (emailChanged)
            {
                ThrowOnError(await users.SetEmailAsync(user, email));
                ThrowOnError(await users.SetUserNameAsync(user, email));
                user.EmailConfirmed = true; // set by the administrator
            }
            user.FullName = req.FullName.Trim();
            user.PhoneNumber = Clean(req.PhoneNumber);
            user.CompanyId = companyId;
            user.IsActive = req.IsActive;
            await UpsertRecordAsync(user, role, req, ct);
            ThrowOnError(await users.UpdateAsync(user));
            if (emailChanged || deactivating) await users.UpdateSecurityStampAsync(user);
            await tx.CommitAsync(ct);

            if (emailChanged || deactivating) await auth.RevokeAllAsync(user.Id, emailChanged ? "Email changed" : "Deactivated", ct);
            statusCache.Invalidate(user.Id);
            return await GetAsync(id, ct);
        }

        public async Task<AccountDto> SetActiveAsync(string id, bool active, CancellationToken ct = default)
        {
            if (id == me.UserId && !active) throw new BadRequestException("You cannot deactivate your own account.");
            var user = await users.FindByIdAsync(id) ?? throw new NotFoundException("User not found.");
            if (user.IsActive == active) return await GetAsync(id, ct);
            await using (var tx = await db.Database.BeginTransactionAsync(ct))
            {
                user.IsActive = active;
                ThrowOnError(await users.UpdateAsync(user));
                // The login and the employee/driver record are one person: keep them in step.
                if (user.EmployeeId is { } e) await db.Employees.Where(x => x.Id == e).ExecuteUpdateAsync(s => s.SetProperty(x => x.IsActive, active), ct);
                if (user.BusDriverId is { } b) await db.BusDrivers.Where(x => x.Id == b).ExecuteUpdateAsync(s => s.SetProperty(x => x.Status, active), ct);
                if (user.TruckDriverId is { } t) await db.TruckDrivers.Where(x => x.Id == t).ExecuteUpdateAsync(s => s.SetProperty(x => x.Status, active), ct);
                if (!active) await users.UpdateSecurityStampAsync(user);
                await tx.CommitAsync(ct);
            }
            if (!active) await auth.RevokeAllAsync(user.Id, "Deactivated", ct);
            statusCache.Invalidate(user.Id);
            try { await emails.SendAccountStatusAsync(user.Email!, user.FullName, active, ct); }
            catch (Exception ex) { logger.LogWarning(ex, "Account status email failed for {UserId}", user.Id); }
            if (active)
                await notifications.NotifyAsync([user.Id], NotificationType.Account, "Account activated", "Your account has been activated.", ct: ct, text: NotificationText.Of("accountActivated"));
            return await GetAsync(id, ct);
        }

        /// <summary>The administrator sets a new password. Old sessions are revoked; non-admins must change it at next sign-in.</summary>
        public async Task ResetPasswordAsync(string id, string newPassword, CancellationToken ct = default)
        {
            var user = await users.FindByIdAsync(id) ?? throw new NotFoundException("User not found.");
            var token = await users.GeneratePasswordResetTokenAsync(user);
            var r = await users.ResetPasswordAsync(user, token, newPassword);
            if (!r.Succeeded) throw new FieldException("NewPassword", string.Join(" ", r.Errors.Select(e => e.Description)));
            if (!await users.IsInRoleAsync(user, Roles.Admin)
                && !(await users.GetClaimsAsync(user)).Any(c => c.Type == EvaClaims.MustChangePasswordUserClaim))
                ThrowOnError(await users.AddClaimAsync(user, new Claim(EvaClaims.MustChangePasswordUserClaim, "true")));
            await users.SetLockoutEndDateAsync(user, null);
            await users.ResetAccessFailedCountAsync(user);
            await auth.RevokeAllAsync(user.Id, "Password reset by administrator", ct);
            logger.LogInformation("Password of {UserId} reset by administrator {AdminId}", user.Id, me.UserId);
        }

        // ───────────── Delete ─────────────

        /// <summary>Deletes the login AND its employee/driver record. Accounts with history must be deactivated instead.</summary>
        public async Task DeleteAsync(string id, CancellationToken ct = default)
        {
            if (id == me.UserId) throw new BadRequestException("You cannot delete your own account.");
            var user = await users.FindByIdAsync(id) ?? throw new NotFoundException("User not found.");
            var hasActivity = await db.Messages.AnyAsync(m => m.SenderUserId == id, ct)
                || await db.Reports.AnyAsync(r => r.CreatedByUserId == id || r.AssignedToUserId == id, ct)
                || await db.ReportHistory.AnyAsync(h => h.ChangedByUserId == id, ct)
                || await db.VehicleLocations.AnyAsync(l => l.ReportedByUserId == id, ct)
                || await db.Conversations.AnyAsync(c => c.CreatedByUserId == id, ct)
                || await db.Attachments.AnyAsync(a => a.UploadedByUserId == id, ct);
            if (hasActivity) throw new ConflictException("This account has operational history (messages, reports or GPS data). Deactivate it instead of deleting it.");

            var (employeeId, busDriverId, truckDriverId) = (user.EmployeeId, user.BusDriverId, user.TruckDriverId);
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            await db.AccountInvitations.Where(i => i.CreatedByUserId == id).ExecuteUpdateAsync(s => s.SetProperty(i => i.CreatedByUserId, (string?)null), ct);
            await db.BusReports.Where(m => m.CreatedByUserId == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.CreatedByUserId, (string?)null), ct);
            await db.TruckReports.Where(m => m.CreatedByUserId == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.CreatedByUserId, (string?)null), ct);
            ThrowOnError(await users.DeleteAsync(user)); // user first: AspNetUsers references the record
            if (employeeId is { } e)
                await db.Employees.Where(x => x.Id == e).ExecuteDeleteAsync(ct); // trip assignments cascade
            if (busDriverId is { } b)
            {
                await db.BusTrips.Where(t => t.BusDriverId == b).ExecuteUpdateAsync(s => s.SetProperty(t => t.BusDriverId, (int?)null), ct);
                await db.BusDrivers.Where(x => x.Id == b).ExecuteDeleteAsync(ct); // bus link cascades
            }
            if (truckDriverId is { } t2)
            {
                await db.TruckTrips.Where(t => t.TruckDriverId == t2).ExecuteUpdateAsync(s => s.SetProperty(t => t.TruckDriverId, (int?)null), ct);
                await db.TruckDrivers.Where(x => x.Id == t2).ExecuteDeleteAsync(ct);
            }
            await tx.CommitAsync(ct);
            statusCache.Invalidate(id);
            logger.LogInformation("Account {UserId} and its record deleted by {AdminId}", id, me.UserId);
        }

        // ───────────── Contacts ─────────────

        /// <summary>People the current user may message: same company (admins: everyone active).</summary>
        public async Task<IReadOnlyList<ContactDto>> ContactsAsync(string? search, CancellationToken ct = default)
        {
            var q = db.Users.AsNoTracking().Where(u => u.IsActive && u.EmailConfirmed && u.Id != me.UserId);
            if (!me.IsAdmin)
            {
                var companyId = me.CompanyId;
                q = q.Where(u => u.CompanyId == companyId ||
                    (u.CompanyId == null && db.UserRoles.Any(ur => ur.UserId == u.Id && db.Roles.Any(r => r.Id == ur.RoleId && r.Name == Roles.Admin))));
            }
            if (!string.IsNullOrWhiteSpace(search)) q = q.Where(u => u.FullName.Contains(search));
            return await (from u in q
                          let role = (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id where ur.UserId == u.Id select r.Name).FirstOrDefault()
                          orderby u.FullName
                          select new ContactDto(u.Id, u.FullName, role ?? "", u.CompanyId, u.company != null ? u.company.Name : null))
                .Take(200).ToListAsync(ct);
        }

        // ───────────── Record + vehicle ─────────────

        /// <summary>Creates or updates the Employee / BusDriver / TruckDriver record of the account (same transaction).</summary>
        private async Task UpsertRecordAsync(ApplicationUser user, string role, AccountRequest req, CancellationToken ct)
        {
            var email = user.Email ?? req.Email.Trim();
            switch (role)
            {
                case Roles.Employee:
                {
                    var e = user.EmployeeId is { } id ? await db.Employees.FirstAsync(x => x.Id == id, ct) : new Employee { CompanyId = user.CompanyId!.Value };
                    e.Name = user.FullName; e.Phone = user.PhoneNumber!; e.Email = email; e.Department = Clean(req.Department);
                    e.PickupLocation = req.PickupLocation!.Trim(); e.PickupLatitude = req.PickupLatitude; e.PickupLongitude = req.PickupLongitude;
                    e.IsActive = req.IsActive;
                    if (e.Id == 0) { db.Employees.Add(e); await db.SaveChangesAsync(ct); user.EmployeeId = e.Id; }
                    else await db.SaveChangesAsync(ct);
                    break;
                }
                case Roles.BusDriver:
                {
                    var license = req.LicenseNumber!.Trim().ToUpperInvariant();
                    if (await db.BusDrivers.AnyAsync(x => x.LicenseNumber == license && x.Id != (user.BusDriverId ?? 0), ct))
                        throw new FieldException("LicenseNumber", "A bus driver with this licence number already exists.", StatusCodes.Status409Conflict);
                    var d = user.BusDriverId is { } id ? await db.BusDrivers.Include(x => x.buses).FirstAsync(x => x.Id == id, ct) : new BusDriver { CompanyId = user.CompanyId!.Value };
                    d.Name = user.FullName; d.Phone = user.PhoneNumber!; d.Email = email; d.Type = req.LicenseType!.Trim(); d.LicenseNumber = license; d.Status = req.IsActive;
                    if (d.Id == 0) db.BusDrivers.Add(d);
                    await AssignBusAsync(d, req.VehicleId, req.ReassignVehicle, ct);
                    await db.SaveChangesAsync(ct);
                    user.BusDriverId = d.Id;
                    break;
                }
                case Roles.TruckDriver:
                {
                    var license = req.LicenseNumber!.Trim().ToUpperInvariant();
                    if (await db.TruckDrivers.AnyAsync(x => x.LicenseNumber == license && x.Id != (user.TruckDriverId ?? 0), ct))
                        throw new FieldException("LicenseNumber", "A truck driver with this licence number already exists.", StatusCodes.Status409Conflict);
                    var d = user.TruckDriverId is { } id ? await db.TruckDrivers.Include(x => x.trucks).FirstAsync(x => x.Id == id, ct) : new TruckDriver { CompanyId = user.CompanyId!.Value };
                    d.Name = user.FullName; d.Phone = user.PhoneNumber!; d.Email = email; d.Type = req.LicenseType!.Trim(); d.LicenseNumber = license; d.Status = req.IsActive;
                    if (d.Id == 0) db.TruckDrivers.Add(d);
                    await AssignTruckAsync(d, req.VehicleId, req.ReassignVehicle, ct);
                    await db.SaveChangesAsync(ct);
                    user.TruckDriverId = d.Id;
                    break;
                }
            }
        }

        public async Task AssignVehicleAsync(string role, int driverId, int? vehicleId, bool reassign, CancellationToken ct = default)
        {
            if (role == Roles.BusDriver)
                await AssignBusAsync(await db.BusDrivers.Include(x => x.buses).FirstOrDefaultAsync(x => x.Id == driverId, ct) ?? throw new NotFoundException("Driver not found."), vehicleId, reassign, ct);
            else
                await AssignTruckAsync(await db.TruckDrivers.Include(x => x.trucks).FirstOrDefaultAsync(x => x.Id == driverId, ct) ?? throw new NotFoundException("Driver not found."), vehicleId, reassign, ct);
            await db.SaveChangesAsync(ct);
        }

        /// <summary>One bus per driver and one driver per bus. Moving a bus away from another driver needs confirmation.</summary>
        private async Task AssignBusAsync(BusDriver d, int? busId, bool reassign, CancellationToken ct)
        {
            if (busId is null) { d.buses!.Clear(); return; }
            var bus = await db.Buses.Include(b => b.busDrivers).FirstOrDefaultAsync(b => b.Id == busId, ct) ?? throw new FieldException("VehicleId", "Bus not found.");
            if (bus.CompanyId != d.CompanyId) throw new FieldException("VehicleId", "The bus belongs to another company.");
            if (!bus.Status && !d.buses!.Any(b => b.Id == busId)) throw new FieldException("VehicleId", "The selected bus is not active.");
            var others = bus.busDrivers!.Where(x => !ReferenceEquals(x, d) && (d.Id == 0 || x.Id != d.Id)).ToList();
            if (others.Count > 0 && !reassign)
                throw new VehicleAssignedException(others[0].Name, $"This vehicle is assigned to {others[0].Name}. Move it to this driver?");
            foreach (var o in others) bus.busDrivers!.Remove(o);
            d.buses!.Clear();
            d.buses.Add(bus);
        }

        private async Task AssignTruckAsync(TruckDriver d, int? truckId, bool reassign, CancellationToken ct)
        {
            if (truckId is null) { d.trucks!.Clear(); return; }
            var truck = await db.Trucks.Include(b => b.truckDrivers).FirstOrDefaultAsync(b => b.Id == truckId, ct) ?? throw new FieldException("VehicleId", "Truck not found.");
            if (truck.CompanyId != d.CompanyId) throw new FieldException("VehicleId", "The truck belongs to another company.");
            if (!truck.Status && !d.trucks!.Any(b => b.Id == truckId)) throw new FieldException("VehicleId", "The selected truck is not active.");
            var others = truck.truckDrivers!.Where(x => !ReferenceEquals(x, d) && (d.Id == 0 || x.Id != d.Id)).ToList();
            if (others.Count > 0 && !reassign)
                throw new VehicleAssignedException(others[0].Name, $"This vehicle is assigned to {others[0].Name}. Move it to this driver?");
            foreach (var o in others) truck.truckDrivers!.Remove(o);
            d.trucks!.Clear();
            d.trucks.Add(truck);
        }

        // ───────────── Validation helpers ─────────────

        private static string ValidateRole(string role)
        {
            if (role == Roles.Supervisor) throw new FieldException("Role", "The Supervisor role is no longer available. Use Admin instead.");
            var match = Roles.Assignable.FirstOrDefault(r => string.Equals(r, role, StringComparison.OrdinalIgnoreCase));
            return match ?? throw new FieldException("Role", $"Role must be one of: {string.Join(", ", Roles.Assignable)}.");
        }

        private async Task<int?> ResolveCompanyAsync(string role, int? companyId, CancellationToken ct)
        {
            if (role == Roles.Admin && companyId is null) return null; // administrators are global
            if (companyId is null) throw new FieldException("CompanyId", "A company is required for this role.");
            if (!await db.Companies.AnyAsync(c => c.Id == companyId, ct)) throw new FieldException("CompanyId", "Company not found.");
            return companyId;
        }

        private static void ValidateRoleFields(string role, AccountRequest r)
        {
            if (role == Roles.Admin) return;
            if (string.IsNullOrWhiteSpace(r.PhoneNumber)) throw new FieldException("PhoneNumber", "A phone number is required.");
            if (role == Roles.Employee)
            {
                if (string.IsNullOrWhiteSpace(r.PickupLocation) || r.PickupLocation.Trim().Length < 2) throw new FieldException("PickupLocation", "A pickup location is required.");
                if (r.PickupLatitude.HasValue != r.PickupLongitude.HasValue) throw new FieldException("PickupLatitude", "Provide both latitude and longitude, or neither.");
            }
            else
            {
                if (string.IsNullOrWhiteSpace(r.LicenseType)) throw new FieldException("LicenseType", "The licence type is required.");
                if (string.IsNullOrWhiteSpace(r.LicenseNumber) || r.LicenseNumber.Trim().Length < 3) throw new FieldException("LicenseNumber", "The licence number is required.");
            }
        }

        private static void ThrowOnError(IdentityResult r)
        {
            if (r.Succeeded) return;
            var codes = r.Errors.Select(e => e.Code).ToList();
            var text = string.Join(" ", r.Errors.Select(e => e.Description));
            if (codes.Any(c => c is "DuplicateEmail" or "DuplicateUserName"))
                throw new FieldException("Email", "An account with this email already exists.", StatusCodes.Status409Conflict);
            if (codes.Any(c => c.StartsWith("Password", StringComparison.Ordinal))) throw new FieldException("Password", text);
            if (codes.Any(c => c.Contains("Email", StringComparison.Ordinal))) throw new FieldException("Email", text);
            throw new BadRequestException(text);
        }

        private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
    }

    public interface ISetupService
    {
        Task<SetupStatusDto> StatusAsync(CancellationToken ct = default);
        Task CreateInitialAdminAsync(SetupAdminRequest req, CancellationToken ct = default);
    }

    /// <summary>One-time creation of the first administrator, protected by a secret from configuration.</summary>
    public sealed class SetupService(UserManager<ApplicationUser> users, IOptions<BootstrapOptions> options, ILogger<SetupService> logger) : ISetupService
    {
        public async Task<SetupStatusDto> StatusAsync(CancellationToken ct = default)
        {
            var admins = await users.GetUsersInRoleAsync(Roles.Admin);
            return new SetupStatusDto(admins.Count == 0, !string.IsNullOrWhiteSpace(options.Value.SetupToken));
        }

        public async Task CreateInitialAdminAsync(SetupAdminRequest req, CancellationToken ct = default)
        {
            var expected = options.Value.SetupToken;
            if (string.IsNullOrWhiteSpace(expected)) throw new ForbiddenException("Initial setup is disabled. Configure Bootstrap:SetupToken.");
            if (!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(req.SetupToken), Encoding.UTF8.GetBytes(expected)))
                throw new ForbiddenException("Invalid setup token.");
            if ((await users.GetUsersInRoleAsync(Roles.Admin)).Count > 0) throw new ConflictException("An administrator already exists. Setup is complete.");
            if (await users.FindByEmailAsync(req.Email.Trim()) is not null) throw new ConflictException("An account with this email already exists.");

            var user = new ApplicationUser { UserName = req.Email.Trim(), Email = req.Email.Trim(), FullName = req.FullName.Trim(), EmailConfirmed = true };
            var r = await users.CreateAsync(user, req.Password);
            if (!r.Succeeded) throw new BadRequestException(string.Join(" ", r.Errors.Select(e => e.Description)));
            await users.AddToRoleAsync(user, Roles.Admin);
            logger.LogWarning("Initial administrator {UserId} created through the setup endpoint. Remove Bootstrap:SetupToken now.", user.Id);
        }
    }
}
