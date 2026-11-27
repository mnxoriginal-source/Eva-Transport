using System.Security.Cryptography;
using System.Text;
using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Models.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Eva_Transport_API.Services
{
    public interface IUserService
    {
        Task<PagedResult<UserDto>> ListAsync(UserQuery q, CancellationToken ct = default);
        Task<UserDto> GetAsync(string id, CancellationToken ct = default);
        Task<UserDto> CreateAsync(CreateUserRequest req, CancellationToken ct = default);
        Task<UserDto> UpdateAsync(string id, UpdateUserRequest req, CancellationToken ct = default);
        Task<UserDto> SetActiveAsync(string id, bool active, CancellationToken ct = default);
        Task<UserDto> ResendInvitationAsync(string id, CancellationToken ct = default);
        Task DeleteAsync(string id, CancellationToken ct = default);
        Task<IReadOnlyList<ContactDto>> ContactsAsync(string? search, CancellationToken ct = default);
    }

    /// <summary>Account management. Only administrators reach these methods (enforced in the controller).</summary>
    public sealed class UserService(
        AppDbContext db, UserManager<ApplicationUser> users, IAuthService auth, IAccountEmails emails,
        INotificationService notifications, IUserStatusCache statusCache, ICurrentUser me, ILogger<UserService> logger) : IUserService
    {
        private IQueryable<UserDto> Project(IQueryable<ApplicationUser> q)
        {
            var now = DateTime.UtcNow;
            return from u in q
                   let role = (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id where ur.UserId == u.Id select r.Name).FirstOrDefault()
                   let inv = db.AccountInvitations.Where(i => i.UserId == u.Id && i.AcceptedAt == null && i.RevokedAt == null && i.ExpiresAt > now)
                        .OrderByDescending(i => i.ExpiresAt).Select(i => (DateTime?)i.ExpiresAt).FirstOrDefault()
                   select new UserDto(u.Id, u.FullName, u.Email!, role ?? "", u.IsActive, u.EmailConfirmed,
                       u.CompanyId, u.company != null ? u.company.Name : null, u.EmployeeId, u.BusDriverId, u.TruckDriverId,
                       u.PhoneNumber, u.CreatedAt, u.LastLoginAt, !u.EmailConfirmed, inv);
        }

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
            var items = await Project(sorted.Skip((q.Page - 1) * q.PageSize).Take(q.PageSize)).ToListAsync(ct);
            return new PagedResult<UserDto>(items, q.Page, q.PageSize, total);
        }

        public async Task<UserDto> GetAsync(string id, CancellationToken ct = default)
            => await Project(db.Users.AsNoTracking().Where(u => u.Id == id)).FirstOrDefaultAsync(ct) ?? throw new NotFoundException("User not found.");

        public async Task<UserDto> CreateAsync(CreateUserRequest req, CancellationToken ct = default)
        {
            var email = req.Email.Trim();
            if (await users.FindByEmailAsync(email) is not null) throw new ConflictException("An account with this email already exists.");
            var links = await ValidateLinksAsync(req.Role, req.CompanyId, req.EmployeeId, req.BusDriverId, req.TruckDriverId, null, ct);

            var user = new ApplicationUser
            {
                UserName = email, Email = email, FullName = req.FullName.Trim(),
                PhoneNumber = string.IsNullOrWhiteSpace(req.PhoneNumber) ? null : req.PhoneNumber.Trim(),
                CompanyId = links.CompanyId, EmployeeId = links.EmployeeId, BusDriverId = links.BusDriverId, TruckDriverId = links.TruckDriverId,
                EmailConfirmed = false, IsActive = true
            };

            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var created = await users.CreateAsync(user); // no password: the user sets it via the invitation link
            if (!created.Succeeded) throw new BadRequestException(string.Join(" ", created.Errors.Select(e => e.Description)));
            var roleResult = await users.AddToRoleAsync(user, req.Role);
            if (!roleResult.Succeeded) throw new BadRequestException(string.Join(" ", roleResult.Errors.Select(e => e.Description)));
            await tx.CommitAsync(ct);

            try { await auth.CreateInvitationAsync(user, me.UserId, ct); }
            catch (Exception ex)
            {
                // Account exists; the admin can resend once email is configured.
                logger.LogError(ex, "Invitation email for user {UserId} could not be sent", user.Id);
                throw new BadRequestException("The account was created but the invitation email could not be sent. Check the email configuration and use 'Resend invitation'.");
            }
            logger.LogInformation("User {UserId} created with role {Role} by {AdminId}", user.Id, req.Role, me.UserId);
            return await GetAsync(user.Id, ct);
        }

        public async Task<UserDto> UpdateAsync(string id, UpdateUserRequest req, CancellationToken ct = default)
        {
            var user = await users.FindByIdAsync(id) ?? throw new NotFoundException("User not found.");
            var currentRole = (await users.GetRolesAsync(user)).FirstOrDefault();
            if (id == me.UserId && req.Role != Roles.Admin) throw new BadRequestException("You cannot remove your own administrator role.");
            var links = await ValidateLinksAsync(req.Role, req.CompanyId, req.EmployeeId, req.BusDriverId, req.TruckDriverId, id, ct);

            user.FullName = req.FullName.Trim();
            user.PhoneNumber = string.IsNullOrWhiteSpace(req.PhoneNumber) ? null : req.PhoneNumber.Trim();
            user.CompanyId = links.CompanyId;
            user.EmployeeId = links.EmployeeId;
            user.BusDriverId = links.BusDriverId;
            user.TruckDriverId = links.TruckDriverId;

            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var r = await users.UpdateAsync(user);
            if (!r.Succeeded) throw new BadRequestException(string.Join(" ", r.Errors.Select(e => e.Description)));
            if (currentRole != req.Role)
            {
                if (currentRole is not null) await users.RemoveFromRoleAsync(user, currentRole);
                await users.AddToRoleAsync(user, req.Role);
            }
            // Role / company / link changes must not keep working through old tokens.
            await users.UpdateSecurityStampAsync(user);
            await tx.CommitAsync(ct);
            await auth.RevokeAllAsync(user.Id, "Account updated", ct);
            return await GetAsync(id, ct);
        }

        public async Task<UserDto> SetActiveAsync(string id, bool active, CancellationToken ct = default)
        {
            if (id == me.UserId && !active) throw new BadRequestException("You cannot deactivate your own account.");
            var user = await users.FindByIdAsync(id) ?? throw new NotFoundException("User not found.");
            if (user.IsActive == active) return await GetAsync(id, ct);
            user.IsActive = active;
            await users.UpdateAsync(user);
            if (!active)
            {
                await users.UpdateSecurityStampAsync(user);
                await auth.RevokeAllAsync(user.Id, "Deactivated", ct);
            }
            statusCache.Invalidate(user.Id);
            try { if (user.EmailConfirmed) await emails.SendAccountStatusAsync(user.Email!, user.FullName, active, ct); }
            catch (Exception ex) { logger.LogWarning(ex, "Account status email failed for {UserId}", user.Id); }
            if (active)
                await notifications.NotifyAsync([user.Id], NotificationType.Account, "Account activated", "Your account has been activated.", ct: ct);
            return await GetAsync(id, ct);
        }

        public async Task<UserDto> ResendInvitationAsync(string id, CancellationToken ct = default)
        {
            var user = await users.FindByIdAsync(id) ?? throw new NotFoundException("User not found.");
            if (user.EmailConfirmed || await users.HasPasswordAsync(user)) throw new BadRequestException("This user has already set a password.");
            if (!user.IsActive) throw new BadRequestException("Activate the account before resending the invitation.");
            try { await auth.CreateInvitationAsync(user, me.UserId, ct); }
            catch (Exception ex)
            {
                logger.LogError(ex, "Invitation email for user {UserId} could not be sent", user.Id);
                throw new BadRequestException("The invitation email could not be sent. Check the email configuration.");
            }
            return await GetAsync(id, ct);
        }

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

            await using var tx = await db.Database.BeginTransactionAsync(ct);
            await db.AccountInvitations.Where(i => i.CreatedByUserId == id).ExecuteUpdateAsync(s => s.SetProperty(i => i.CreatedByUserId, (string?)null), ct);
            await db.BusReports.Where(m => m.CreatedByUserId == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.CreatedByUserId, (string?)null), ct);
            await db.TruckReports.Where(m => m.CreatedByUserId == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.CreatedByUserId, (string?)null), ct);
            var r = await users.DeleteAsync(user);
            if (!r.Succeeded) throw new BadRequestException(string.Join(" ", r.Errors.Select(e => e.Description)));
            await tx.CommitAsync(ct);
            statusCache.Invalidate(id);
        }

        /// <summary>People the current user may message: same company (admins: everyone active).</summary>
        public async Task<IReadOnlyList<ContactDto>> ContactsAsync(string? search, CancellationToken ct = default)
        {
            var q = db.Users.AsNoTracking().Where(u => u.IsActive && u.EmailConfirmed && u.Id != me.UserId);
            if (!me.IsAdmin)
            {
                var companyId = me.CompanyId;
                // Same company, plus system administrators.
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

        private record Links(int? CompanyId, int? EmployeeId, int? BusDriverId, int? TruckDriverId);

        private async Task<Links> ValidateLinksAsync(string role, int? companyId, int? employeeId, int? busDriverId, int? truckDriverId, string? userId, CancellationToken ct)
        {
            if (!Roles.All.Contains(role)) throw new BadRequestException($"Role must be one of: {string.Join(", ", Roles.All)}.");

            if (role == Roles.Admin)
            {
                if (employeeId.HasValue || busDriverId.HasValue || truckDriverId.HasValue)
                    throw new BadRequestException("Administrator accounts cannot be linked to employee or driver records.");
                if (companyId.HasValue && !await db.Companies.AnyAsync(c => c.Id == companyId, ct)) throw new BadRequestException("Company not found.");
                return new Links(companyId, null, null, null);
            }

            if (!companyId.HasValue) throw new BadRequestException("A company is required for this role.");
            if (!await db.Companies.AnyAsync(c => c.Id == companyId, ct)) throw new BadRequestException("Company not found.");

            int? emp = null, bus = null, truck = null;
            switch (role)
            {
                case Roles.Employee:
                    emp = employeeId ?? throw new BadRequestException("Employee accounts must be linked to an employee record.");
                    if (!await db.Employees.AnyAsync(e => e.Id == emp && e.CompanyId == companyId, ct))
                        throw new BadRequestException("The employee record does not exist in the selected company.");
                    if (await db.Users.AnyAsync(u => u.EmployeeId == emp && u.Id != userId, ct))
                        throw new ConflictException("This employee record is already linked to another account.");
                    break;
                case Roles.BusDriver:
                    bus = busDriverId ?? throw new BadRequestException("Bus driver accounts must be linked to a bus driver record.");
                    if (!await db.BusDrivers.AnyAsync(d => d.Id == bus && d.CompanyId == companyId, ct))
                        throw new BadRequestException("The bus driver record does not exist in the selected company.");
                    if (await db.Users.AnyAsync(u => u.BusDriverId == bus && u.Id != userId, ct))
                        throw new ConflictException("This bus driver record is already linked to another account.");
                    break;
                case Roles.TruckDriver:
                    truck = truckDriverId ?? throw new BadRequestException("Truck driver accounts must be linked to a truck driver record.");
                    if (!await db.TruckDrivers.AnyAsync(d => d.Id == truck && d.CompanyId == companyId, ct))
                        throw new BadRequestException("The truck driver record does not exist in the selected company.");
                    if (await db.Users.AnyAsync(u => u.TruckDriverId == truck && u.Id != userId, ct))
                        throw new ConflictException("This truck driver record is already linked to another account.");
                    break;
                case Roles.Supervisor:
                    if (employeeId.HasValue)
                    {
                        if (!await db.Employees.AnyAsync(e => e.Id == employeeId && e.CompanyId == companyId, ct))
                            throw new BadRequestException("The employee record does not exist in the selected company.");
                        if (await db.Users.AnyAsync(u => u.EmployeeId == employeeId && u.Id != userId, ct))
                            throw new ConflictException("This employee record is already linked to another account.");
                        emp = employeeId;
                    }
                    break;
            }
            return new Links(companyId, emp, bus, truck);
        }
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
