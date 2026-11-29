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
    /// Authentication. There is intentionally NO registration endpoint: the administrator creates every
    /// account with an email + password (UsersController); the person changes it at first sign-in.
    /// </summary>
    [ApiController]
    [Route("api/auth")]
    public sealed class AuthController(IAuthService auth, ICurrentUser me, IOptions<JwtOptions> jwt) : ControllerBase
    {
        private string? Ip => HttpContext.Connection.RemoteIpAddress?.ToString();

        /// <summary>The Flutter app sends <c>X-Client: mobile</c>; it receives the refresh token in the body instead of a cookie.</summary>
        private bool IsMobile => string.Equals(Request.Headers["X-Client"], "mobile", StringComparison.OrdinalIgnoreCase);

        [HttpPost("login"), AllowAnonymous, EnableRateLimiting(RateLimits.Auth)]
        public async Task<ActionResult<AuthResponse>> Login(LoginRequest req, CancellationToken ct)
            => Respond(await auth.LoginAsync(req, Ip, ct));

        [HttpPost("refresh"), AllowAnonymous, EnableRateLimiting(RateLimits.Refresh)]
        public async Task<ActionResult<AuthResponse>> Refresh([FromBody] RefreshRequest? req, CancellationToken ct)
        {
            var token = Request.Cookies[jwt.Value.RefreshCookieName] ?? req?.RefreshToken;
            if (string.IsNullOrEmpty(token)) throw new UnauthorizedException("No active session.");
            try
            {
                return Respond(await auth.RefreshAsync(token, Ip, ct));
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
            var token = Request.Cookies[jwt.Value.RefreshCookieName];
            // Mobile clients send { refreshToken } in the body. Browsers send no body at all, so the body is only read
            // for mobile requests with a JSON content type (a [FromBody] parameter would reject the browser's empty request).
            if (string.IsNullOrEmpty(token) && IsMobile && Request.HasJsonContentType())
                token = (await Request.ReadFromJsonAsync<RefreshRequest>(ct))?.RefreshToken;
            await auth.LogoutAsync(token, ct);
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
            return Respond(await auth.ChangePasswordAsync(me.UserId, req, Ip, ct));
        }

        [HttpGet("me"), Authorize]
        public Task<MeDto> Me(CancellationToken ct) => auth.GetMeAsync(me.UserId, ct);

        [HttpPut("me"), Authorize]
        public Task<MeDto> UpdateMe(UpdateProfileRequest req, CancellationToken ct) => auth.UpdateProfileAsync(me.UserId, req, ct);

        /// <summary>Browsers: refresh token as httpOnly cookie, body unchanged. Mobile: no cookie, refresh token in the body.</summary>
        private ActionResult<AuthResponse> Respond(AuthResult result)
        {
            if (IsMobile)
            {
                var r = result.Response;
                return Ok(new MobileAuthResponse(r.AccessToken, r.ExpiresAt, r.User, result.RefreshToken, result.RefreshExpiresAt));
            }
            SetRefreshCookie(result.RefreshToken, result.RefreshExpiresAt);
            return result.Response;
        }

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
