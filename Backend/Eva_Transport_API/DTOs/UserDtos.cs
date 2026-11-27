using System.ComponentModel.DataAnnotations;
using Eva_Transport_API.Infrastructure;

namespace Eva_Transport_API.DTOs
{
    public record UserDto(
        string Id, string FullName, string Email, string Role, bool IsActive, bool EmailConfirmed,
        int? CompanyId, string? CompanyName, int? EmployeeId, int? BusDriverId, int? TruckDriverId,
        string? PhoneNumber, DateTime CreatedAt, DateTime? LastLoginAt, bool InvitationPending, DateTime? InvitationExpiresAt);

    public class CreateUserRequest
    {
        [Required, StringLength(150, MinimumLength = 2)] public string FullName { get; set; } = string.Empty;
        [Required, EmailAddress, StringLength(256)] public string Email { get; set; } = string.Empty;
        [Required, StringLength(20)] public string Role { get; set; } = string.Empty;
        public int? CompanyId { get; set; }
        public int? EmployeeId { get; set; }
        public int? BusDriverId { get; set; }
        public int? TruckDriverId { get; set; }
        [Phone, StringLength(20)] public string? PhoneNumber { get; set; }
    }

    public class UpdateUserRequest
    {
        [Required, StringLength(150, MinimumLength = 2)] public string FullName { get; set; } = string.Empty;
        [Required, StringLength(20)] public string Role { get; set; } = string.Empty;
        public int? CompanyId { get; set; }
        public int? EmployeeId { get; set; }
        public int? BusDriverId { get; set; }
        public int? TruckDriverId { get; set; }
        [Phone, StringLength(20)] public string? PhoneNumber { get; set; }
    }

    public class UserQuery : PagedQuery
    {
        public int? CompanyId { get; set; }
        [StringLength(20)] public string? Role { get; set; }
        public bool? IsActive { get; set; }
    }

    public record ContactDto(string Id, string FullName, string Role, int? CompanyId, string? CompanyName);
}
