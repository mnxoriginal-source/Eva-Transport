using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models.Identity;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Eva_Transport_API.Services
{
    public interface ITokenService
    {
        (string Token, DateTime ExpiresAt) CreateAccessToken(ApplicationUser user, string role, bool mustChangePassword = false);
        string CreateOpaqueToken();
    }

    public static class TokenHasher
    {
        /// <summary>SHA-256 hex. Opaque tokens (refresh, invitation) are stored only as hashes.</summary>
        public static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    }

    public sealed class TokenService(IOptions<JwtOptions> options) : ITokenService
    {
        private readonly JwtOptions _opt = options.Value;

        public (string Token, DateTime ExpiresAt) CreateAccessToken(ApplicationUser user, string role, bool mustChangePassword = false)
        {
            var expires = DateTime.UtcNow.AddMinutes(_opt.AccessTokenMinutes);
            var claims = new List<Claim>
            {
                new(ClaimTypes.NameIdentifier, user.Id),
                new(ClaimTypes.Role, role),
                new(EvaClaims.FullName, user.FullName),
                new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N")),
                new("security_stamp", user.SecurityStamp ?? string.Empty),
            };
            if (mustChangePassword) claims.Add(new(EvaClaims.MustChangePassword, "true"));
            if (user.CompanyId is { } c) claims.Add(new(EvaClaims.CompanyId, c.ToString()));
            if (user.EmployeeId is { } e) claims.Add(new(EvaClaims.EmployeeId, e.ToString()));
            if (user.BusDriverId is { } b) claims.Add(new(EvaClaims.BusDriverId, b.ToString()));
            if (user.TruckDriverId is { } t) claims.Add(new(EvaClaims.TruckDriverId, t.ToString()));

            var descriptor = new SecurityTokenDescriptor
            {
                Issuer = _opt.Issuer,
                Audience = _opt.Audience,
                Subject = new ClaimsIdentity(claims),
                Expires = expires,
                NotBefore = DateTime.UtcNow.AddSeconds(-5),
                SigningCredentials = new SigningCredentials(SigningKey(_opt), SecurityAlgorithms.HmacSha256)
            };
            return (new JsonWebTokenHandler().CreateToken(descriptor), expires);
        }

        public string CreateOpaqueToken() => Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(48));

        public static SymmetricSecurityKey SigningKey(JwtOptions opt)
        {
            var bytes = Encoding.UTF8.GetBytes(opt.SigningKey ?? string.Empty);
            if (bytes.Length < 32)
                throw new InvalidOperationException("Jwt:SigningKey must be configured with at least 32 bytes (use user-secrets or an environment variable).");
            return new SymmetricSecurityKey(bytes);
        }
    }
}
