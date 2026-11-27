using Eva_Transport_API.Models.AboutBus;
using Eva_Transport_API.Models.AboutTruck;
using Microsoft.AspNetCore.Identity;

namespace Eva_Transport_API.Models.Identity
{
    public class ApplicationUser : IdentityUser
    {
        public string FullName { get; set; } = string.Empty;
        public bool IsActive { get; set; } = true;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? LastLoginAt { get; set; }

        /// <summary>Null only for system administrators.</summary>
        public int? CompanyId { get; set; }
        public Company? company { get; set; }

        public int? EmployeeId { get; set; }
        public Employee? employee { get; set; }
        public int? BusDriverId { get; set; }
        public BusDriver? busDriver { get; set; }
        public int? TruckDriverId { get; set; }
        public TruckDriver? truckDriver { get; set; }

        public ICollection<RefreshToken> refreshTokens { get; set; } = new List<RefreshToken>();
    }

    public class RefreshToken
    {
        public int Id { get; set; }
        public string UserId { get; set; } = string.Empty;
        public ApplicationUser? user { get; set; }
        /// <summary>SHA-256 hash of the token. The raw token is never stored.</summary>
        public string TokenHash { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime ExpiresAt { get; set; }
        public DateTime? RevokedAt { get; set; }
        public string? RevokedReason { get; set; }
        public string? ReplacedByTokenHash { get; set; }
        public string? CreatedByIp { get; set; }

        public bool IsActive => RevokedAt == null && DateTime.UtcNow < ExpiresAt;
    }

    public class AccountInvitation
    {
        public int Id { get; set; }
        public string UserId { get; set; } = string.Empty;
        public ApplicationUser? user { get; set; }
        /// <summary>SHA-256 hash of the invitation token.</summary>
        public string TokenHash { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime ExpiresAt { get; set; }
        public DateTime? AcceptedAt { get; set; }
        public DateTime? RevokedAt { get; set; }
        public string? CreatedByUserId { get; set; }
        public ApplicationUser? createdBy { get; set; }
    }
}
