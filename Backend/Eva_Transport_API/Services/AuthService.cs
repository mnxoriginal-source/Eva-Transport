using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using System.Text;

namespace Eva_Transport_API.Services
{
    public record AuthResult(AuthResponse Response, string RefreshToken, DateTime RefreshExpiresAt);

    /// <summary>Caches (IsActive, SecurityStamp) per user so every request can reject deactivated users / revoked tokens cheaply.</summary>
    public interface IUserStatusCache
    {
        Task<bool> IsValidAsync(string userId, string? securityStamp, CancellationToken ct = default);
        void Invalidate(string userId);
    }

    public sealed class UserStatusCache(IMemoryCache cache, IServiceScopeFactory scopes) : IUserStatusCache
    {
        private static string Key(string id) => "user-status:" + id;

        public async Task<bool> IsValidAsync(string userId, string? securityStamp, CancellationToken ct = default)
        {
            if (!cache.TryGetValue(Key(userId), out (bool Active, string? Stamp) status))
            {
                using var scope = scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var row = await db.Users.AsNoTracking().Where(u => u.Id == userId)
                    .Select(u => new { u.IsActive, u.SecurityStamp }).FirstOrDefaultAsync(ct);
                status = row is null ? (false, null) : (row.IsActive, row.SecurityStamp);
                cache.Set(Key(userId), status, TimeSpan.FromSeconds(30));
            }
            return status.Active && status.Stamp == securityStamp;
        }

        public void Invalidate(string userId) => cache.Remove(Key(userId));
    }

    public interface IAuthService
    {
        Task<AuthResult> LoginAsync(LoginRequest req, string? ip, CancellationToken ct = default);
        Task<AuthResult> RefreshAsync(string refreshToken, string? ip, CancellationToken ct = default);
        Task LogoutAsync(string? refreshToken, CancellationToken ct = default);
        Task RevokeAllAsync(string userId, string reason, CancellationToken ct = default);
        Task ForgotPasswordAsync(string email, CancellationToken ct = default);
        Task ResetPasswordAsync(ResetPasswordRequest req, CancellationToken ct = default);
        Task<AuthResult> ChangePasswordAsync(string userId, ChangePasswordRequest req, string? ip, CancellationToken ct = default);
        Task<InvitationInfoDto> GetInvitationAsync(string token, CancellationToken ct = default);
        Task AcceptInvitationAsync(AcceptInvitationRequest req, CancellationToken ct = default);
        Task<MeDto> GetMeAsync(string userId, CancellationToken ct = default);
        Task<MeDto> UpdateProfileAsync(string userId, UpdateProfileRequest req, CancellationToken ct = default);
        Task<(string Token, DateTime ExpiresAt)> CreateInvitationAsync(ApplicationUser user, string? createdBy, CancellationToken ct = default);
    }

    public sealed class AuthService(
        AppDbContext db,
        UserManager<ApplicationUser> users,
        SignInManager<ApplicationUser> signIn,
        ITokenService tokens,
        IAccountEmails emails,
        IUserStatusCache statusCache,
        IOptions<JwtOptions> jwt,
        IOptions<AppOptions> app,
        ILogger<AuthService> logger) : IAuthService
    {
        public async Task<AuthResult> LoginAsync(LoginRequest req, string? ip, CancellationToken ct = default)
        {
            var user = await users.FindByEmailAsync(req.Email.Trim());
            if (user is null || !await users.HasPasswordAsync(user))
            {
                // Spend comparable time hashing so response timing does not reveal which emails exist.
                users.PasswordHasher.HashPassword(new ApplicationUser(), req.Password);
                throw new UnauthorizedException("Invalid email or password.");
            }

            var result = await signIn.CheckPasswordSignInAsync(user, req.Password, lockoutOnFailure: true);
            if (result.IsLockedOut)
                throw new UnauthorizedException("Account temporarily locked after repeated failed attempts. Try again later.");
            if (!result.Succeeded)
                throw new UnauthorizedException("Invalid email or password.");
            if (!user.IsActive)
                throw new UnauthorizedException("This account has been deactivated. Contact your administrator.");

            user.LastLoginAt = DateTime.UtcNow;
            await users.UpdateAsync(user);
            logger.LogInformation("User {UserId} signed in", user.Id);
            return await IssueAsync(user, ip, ct);
        }

        public async Task<AuthResult> RefreshAsync(string refreshToken, string? ip, CancellationToken ct = default)
        {
            var hash = TokenHasher.Hash(refreshToken);
            var stored = await db.RefreshTokens.Include(t => t.user).FirstOrDefaultAsync(t => t.TokenHash == hash, ct)
                ?? throw new UnauthorizedException("Invalid session.");

            if (stored.RevokedAt is not null)
            {
                // Token reuse: someone replayed a rotated token. Revoke the whole session family for safety.
                logger.LogWarning("Refresh token reuse detected for user {UserId}", stored.UserId);
                await RevokeAllAsync(stored.UserId, "Reuse detected", ct);
                throw new UnauthorizedException("Session expired. Please sign in again.");
            }
            if (stored.ExpiresAt <= DateTime.UtcNow || stored.user is null || !stored.user.IsActive)
                throw new UnauthorizedException("Session expired. Please sign in again.");

            var result = await IssueAsync(stored.user, ip, ct, save: false);
            stored.RevokedAt = DateTime.UtcNow;
            stored.RevokedReason = "Rotated";
            stored.ReplacedByTokenHash = TokenHasher.Hash(result.RefreshToken);
            await db.SaveChangesAsync(ct);
            return result;
        }

        public async Task LogoutAsync(string? refreshToken, CancellationToken ct = default)
        {
            if (string.IsNullOrEmpty(refreshToken)) return;
            var hash = TokenHasher.Hash(refreshToken);
            await db.RefreshTokens.Where(t => t.TokenHash == hash && t.RevokedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, DateTime.UtcNow).SetProperty(t => t.RevokedReason, "Logout"), ct);
        }

        public async Task RevokeAllAsync(string userId, string reason, CancellationToken ct = default)
        {
            await db.RefreshTokens.Where(t => t.UserId == userId && t.RevokedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, DateTime.UtcNow).SetProperty(t => t.RevokedReason, reason), ct);
            statusCache.Invalidate(userId);
        }

        public async Task ForgotPasswordAsync(string email, CancellationToken ct = default)
        {
            var user = await users.FindByEmailAsync(email.Trim());
            // Always behave the same to avoid account enumeration.
            if (user is null || !user.IsActive || !user.EmailConfirmed) return;
            var token = await users.GeneratePasswordResetTokenAsync(user);
            var encoded = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(token));
            try { await emails.SendPasswordResetAsync(user.Email!, user.FullName, user.Id, encoded, ct); }
            catch (Exception ex) { logger.LogError(ex, "Failed to send password reset email for user {UserId}", user.Id); }
        }

        public async Task ResetPasswordAsync(ResetPasswordRequest req, CancellationToken ct = default)
        {
            var user = await users.FindByIdAsync(req.UserId);
            if (user is null || !user.IsActive) throw new BadRequestException("Invalid or expired reset link.");
            string token;
            try { token = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(req.Token)); }
            catch (FormatException) { throw new BadRequestException("Invalid or expired reset link."); }

            var result = await users.ResetPasswordAsync(user, token, req.NewPassword);
            if (!result.Succeeded)
            {
                if (result.Errors.Any(e => e.Code == "InvalidToken")) throw new BadRequestException("Invalid or expired reset link.");
                throw new BadRequestException(string.Join(" ", result.Errors.Select(e => e.Description)));
            }
            await users.SetLockoutEndDateAsync(user, null);
            await users.ResetAccessFailedCountAsync(user);
            await RevokeAllAsync(user.Id, "Password reset", ct);
            try { await emails.SendPasswordChangedAsync(user.Email!, user.FullName, ct); }
            catch (Exception ex) { logger.LogWarning(ex, "Password-changed email failed for {UserId}", user.Id); }
        }

        public async Task<AuthResult> ChangePasswordAsync(string userId, ChangePasswordRequest req, string? ip, CancellationToken ct = default)
        {
            var user = await users.FindByIdAsync(userId) ?? throw new NotFoundException();
            var result = await users.ChangePasswordAsync(user, req.CurrentPassword, req.NewPassword);
            if (!result.Succeeded)
            {
                if (result.Errors.Any(e => e.Code == "PasswordMismatch")) throw new BadRequestException("Current password is incorrect.");
                throw new BadRequestException(string.Join(" ", result.Errors.Select(e => e.Description)));
            }
            await RevokeAllAsync(user.Id, "Password changed", ct);
            try { await emails.SendPasswordChangedAsync(user.Email!, user.FullName, ct); }
            catch (Exception ex) { logger.LogWarning(ex, "Password-changed email failed for {UserId}", user.Id); }
            return await IssueAsync(user, ip, ct);
        }

        public async Task<(string Token, DateTime ExpiresAt)> CreateInvitationAsync(ApplicationUser user, string? createdBy, CancellationToken ct = default)
        {
            var now = DateTime.UtcNow;
            await db.AccountInvitations.Where(i => i.UserId == user.Id && i.AcceptedAt == null && i.RevokedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.RevokedAt, now), ct);
            var token = tokens.CreateOpaqueToken();
            var expires = now.AddHours(app.Value.InvitationExpiryHours);
            db.AccountInvitations.Add(new AccountInvitation
            {
                UserId = user.Id, TokenHash = TokenHasher.Hash(token), ExpiresAt = expires, CreatedByUserId = createdBy
            });
            await db.SaveChangesAsync(ct);
            await emails.SendInvitationAsync(user.Email!, user.FullName, token, expires, ct);
            return (token, expires);
        }

        public async Task<InvitationInfoDto> GetInvitationAsync(string token, CancellationToken ct = default)
        {
            var inv = await FindValidInvitation(token, ct);
            var role = (await users.GetRolesAsync(inv.user!)).FirstOrDefault() ?? string.Empty;
            var companyName = inv.user!.CompanyId is null ? null
                : await db.Companies.Where(c => c.Id == inv.user.CompanyId).Select(c => c.Name).FirstOrDefaultAsync(ct);
            return new InvitationInfoDto(inv.user.FullName, inv.user.Email!, role, companyName, inv.ExpiresAt);
        }

        public async Task AcceptInvitationAsync(AcceptInvitationRequest req, CancellationToken ct = default)
        {
            var inv = await FindValidInvitation(req.Token, ct);
            var user = inv.user!;
            if (await users.HasPasswordAsync(user)) throw new BadRequestException("This invitation has already been used.");

            var result = await users.AddPasswordAsync(user, req.Password);
            if (!result.Succeeded) throw new BadRequestException(string.Join(" ", result.Errors.Select(e => e.Description)));

            user.EmailConfirmed = true; // possession of the emailed link proves the address
            await users.UpdateAsync(user);
            inv.AcceptedAt = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            statusCache.Invalidate(user.Id);
            logger.LogInformation("Invitation accepted by user {UserId}", user.Id);
        }

        private async Task<AccountInvitation> FindValidInvitation(string token, CancellationToken ct)
        {
            var hash = TokenHasher.Hash(token);
            var inv = await db.AccountInvitations.Include(i => i.user).FirstOrDefaultAsync(i => i.TokenHash == hash, ct);
            if (inv is null || inv.user is null || inv.RevokedAt is not null || inv.AcceptedAt is not null || inv.ExpiresAt <= DateTime.UtcNow || !inv.user.IsActive)
                throw new BadRequestException("This invitation link is invalid or has expired. Ask your administrator to resend it.");
            return inv;
        }

        public async Task<MeDto> GetMeAsync(string userId, CancellationToken ct = default)
        {
            var user = await db.Users.AsNoTracking().Include(u => u.company).FirstOrDefaultAsync(u => u.Id == userId, ct) ?? throw new NotFoundException();
            var role = (await users.GetRolesAsync(user)).FirstOrDefault() ?? string.Empty;
            return ToMe(user, role);
        }

        public async Task<MeDto> UpdateProfileAsync(string userId, UpdateProfileRequest req, CancellationToken ct = default)
        {
            var user = await users.FindByIdAsync(userId) ?? throw new NotFoundException();
            user.FullName = req.FullName.Trim();
            user.PhoneNumber = string.IsNullOrWhiteSpace(req.PhoneNumber) ? null : req.PhoneNumber.Trim();
            var r = await users.UpdateAsync(user);
            if (!r.Succeeded) throw new BadRequestException(string.Join(" ", r.Errors.Select(e => e.Description)));
            return await GetMeAsync(userId, ct);
        }

        private async Task<AuthResult> IssueAsync(ApplicationUser user, string? ip, CancellationToken ct, bool save = true)
        {
            var role = (await users.GetRolesAsync(user)).FirstOrDefault()
                ?? throw new UnauthorizedException("Account has no role assigned. Contact your administrator.");
            var (access, expires) = tokens.CreateAccessToken(user, role);
            var refresh = tokens.CreateOpaqueToken();
            var refreshExpires = DateTime.UtcNow.AddDays(jwt.Value.RefreshTokenDays);
            db.RefreshTokens.Add(new RefreshToken
            {
                UserId = user.Id, TokenHash = TokenHasher.Hash(refresh), ExpiresAt = refreshExpires,
                CreatedByIp = ip is { Length: > 64 } ? ip[..64] : ip
            });
            if (save) await db.SaveChangesAsync(ct);

            var companyName = user.CompanyId is null ? null
                : await db.Companies.Where(c => c.Id == user.CompanyId).Select(c => c.Name).FirstOrDefaultAsync(ct);
            return new AuthResult(new AuthResponse(access, expires, ToMe(user, role, companyName)), refresh, refreshExpires);
        }

        public static MeDto ToMe(ApplicationUser u, string role, string? companyName = null) => new(u.Id, u.FullName, u.Email ?? string.Empty, role, u.IsActive,
            u.CompanyId, companyName ?? u.company?.Name, u.EmployeeId, u.BusDriverId, u.TruckDriverId, u.PhoneNumber, u.CreatedAt, u.LastLoginAt);
    }
}
