using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;

namespace Eva_Transport_API.Controllers
{
    /// <summary>
    /// Authentication. There is intentionally NO registration endpoint: accounts are created by
    /// administrators (UsersController) and activated through emailed invitations.
    /// </summary>
    [ApiController]
    [Route("api/auth")]
    public sealed class AuthController(IAuthService auth, ICurrentUser me, IOptions<JwtOptions> jwt) : ControllerBase
    {
        private string? Ip => HttpContext.Connection.RemoteIpAddress?.ToString();

        [HttpPost("login"), AllowAnonymous, EnableRateLimiting(RateLimits.Auth)]
        public async Task<ActionResult<AuthResponse>> Login(LoginRequest req, CancellationToken ct)
        {
            var result = await auth.LoginAsync(req, Ip, ct);
            SetRefreshCookie(result.RefreshToken, result.RefreshExpiresAt);
            return result.Response;
        }

        [HttpPost("refresh"), AllowAnonymous, EnableRateLimiting(RateLimits.Refresh)]
        public async Task<ActionResult<AuthResponse>> Refresh([FromBody] RefreshRequest? req, CancellationToken ct)
        {
            var token = Request.Cookies[jwt.Value.RefreshCookieName] ?? req?.RefreshToken;
            if (string.IsNullOrEmpty(token)) throw new UnauthorizedException("No active session.");
            try
            {
                var result = await auth.RefreshAsync(token, Ip, ct);
                SetRefreshCookie(result.RefreshToken, result.RefreshExpiresAt);
                return result.Response;
            }
            catch (UnauthorizedException)
            {
                ClearRefreshCookie();
                throw;
            }
        }

        [HttpPost("logout"), AllowAnonymous]
        public async Task<IActionResult> Logout(CancellationToken ct)
        {
            await auth.LogoutAsync(Request.Cookies[jwt.Value.RefreshCookieName], ct);
            ClearRefreshCookie();
            return NoContent();
        }

        /// <summary>Signs out every session of the current user.</summary>
        [HttpPost("logout-all"), Authorize]
        public async Task<IActionResult> LogoutAll(CancellationToken ct)
        {
            await auth.RevokeAllAsync(me.UserId, "Logout all", ct);
            ClearRefreshCookie();
            return NoContent();
        }

        /// <summary>Always returns 202 so that account existence is not revealed.</summary>
        [HttpPost("forgot-password"), AllowAnonymous, EnableRateLimiting(RateLimits.Auth)]
        public async Task<IActionResult> ForgotPassword(ForgotPasswordRequest req, CancellationToken ct)
        {
            await auth.ForgotPasswordAsync(req.Email, ct);
            return Accepted(new { message = "If an active account exists for this email, a reset link has been sent." });
        }

        [HttpPost("reset-password"), AllowAnonymous, EnableRateLimiting(RateLimits.Auth)]
        public async Task<IActionResult> ResetPassword(ResetPasswordRequest req, CancellationToken ct)
        {
            await auth.ResetPasswordAsync(req, ct);
            return NoContent();
        }

        [HttpPost("change-password"), Authorize, EnableRateLimiting(RateLimits.Auth)]
        public async Task<ActionResult<AuthResponse>> ChangePassword(ChangePasswordRequest req, CancellationToken ct)
        {
            var result = await auth.ChangePasswordAsync(me.UserId, req, Ip, ct);
            SetRefreshCookie(result.RefreshToken, result.RefreshExpiresAt);
            return result.Response;
        }

        /// <summary>Validates an invitation token (sent in the body so it does not end up in URLs/logs).</summary>
        [HttpPost("invitations/validate"), AllowAnonymous, EnableRateLimiting(RateLimits.Auth)]
        public Task<InvitationInfoDto> ValidateInvitation(AcceptInvitationTokenRequest req, CancellationToken ct)
            => auth.GetInvitationAsync(req.Token, ct);

        [HttpPost("invitations/accept"), AllowAnonymous, EnableRateLimiting(RateLimits.Auth)]
        public async Task<IActionResult> AcceptInvitation(AcceptInvitationRequest req, CancellationToken ct)
        {
            await auth.AcceptInvitationAsync(req, ct);
            return NoContent();
        }

        [HttpGet("me"), Authorize]
        public Task<MeDto> Me(CancellationToken ct) => auth.GetMeAsync(me.UserId, ct);

        [HttpPut("me"), Authorize]
        public Task<MeDto> UpdateMe(UpdateProfileRequest req, CancellationToken ct) => auth.UpdateProfileAsync(me.UserId, req, ct);

        private void SetRefreshCookie(string token, DateTime expires)
        {
            Response.Cookies.Append(jwt.Value.RefreshCookieName, token, CookieOptions(expires));
        }

        private void ClearRefreshCookie() => Response.Cookies.Delete(jwt.Value.RefreshCookieName, CookieOptions(null));

        private CookieOptions CookieOptions(DateTime? expires) => new()
        {
            HttpOnly = true,
            Secure = jwt.Value.RefreshCookieSecure,
            SameSite = Enum.TryParse<SameSiteMode>(jwt.Value.RefreshCookieSameSite, true, out var s) ? s : SameSiteMode.Lax,
            Path = "/api/auth",
            Expires = expires,
            IsEssential = true
        };
    }

    public class AcceptInvitationTokenRequest
    {
        [System.ComponentModel.DataAnnotations.Required, System.ComponentModel.DataAnnotations.StringLength(200)]
        public string Token { get; set; } = string.Empty;
    }

    [ApiController]
    [Route("api/setup")]
    public sealed class SetupController(ISetupService setup) : ControllerBase
    {
        [HttpGet("status"), AllowAnonymous]
        public Task<SetupStatusDto> Status(CancellationToken ct) => setup.StatusAsync(ct);

        /// <summary>Creates the first administrator. Works only while no administrator exists and only with Bootstrap:SetupToken.</summary>
        [HttpPost("admin"), AllowAnonymous, EnableRateLimiting(RateLimits.Auth)]
        public async Task<IActionResult> CreateAdmin(SetupAdminRequest req, CancellationToken ct)
        {
            await setup.CreateInitialAdminAsync(req, ct);
            return NoContent();
        }
    }

    public static class RateLimits
    {
        public const string Auth = "auth";
        public const string Refresh = "refresh";
        public const string Gps = "gps";
        public const string Geocoding = "geocoding";
    }
}
