using System.ComponentModel.DataAnnotations;

namespace Eva_Transport_API.DTOs
{
    public class LoginRequest
    {
        [Required, EmailAddress, StringLength(256)] public string Email { get; set; } = string.Empty;
        [Required, StringLength(128)] public string Password { get; set; } = string.Empty;
    }

    public class RefreshRequest
    {
        /// <summary>Optional for non-browser clients; browsers use the httpOnly refresh cookie.</summary>
        [StringLength(200)] public string? RefreshToken { get; set; }
    }

    public record AuthResponse(string AccessToken, DateTime ExpiresAt, MeDto User);

    /// <summary>
    /// Returned instead of <see cref="AuthResponse"/> when the request has the header <c>X-Client: mobile</c>.
    /// Mobile apps cannot use the httpOnly cookie well, so they get the refresh token in the body and keep it in
    /// secure storage. Browsers never send this header and keep getting the cookie only.
    /// </summary>
    public record MobileAuthResponse(string AccessToken, DateTime ExpiresAt, MeDto User, string RefreshToken, DateTime RefreshExpiresAt);

    public record MeDto(
        string Id, string FullName, string Email, string Role, bool IsActive,
        int? CompanyId, string? CompanyName, int? EmployeeId, int? BusDriverId, int? TruckDriverId,
        string? PhoneNumber, DateTime CreatedAt, DateTime? LastLoginAt, bool MustChangePassword);

    public class ForgotPasswordRequest
    {
        [Required, EmailAddress, StringLength(256)] public string Email { get; set; } = string.Empty;
    }

    public class ResetPasswordRequest
    {
        [Required, StringLength(450)] public string UserId { get; set; } = string.Empty;
        [Required, StringLength(2000)] public string Token { get; set; } = string.Empty;
        [Required, StringLength(128, MinimumLength = 8)] public string NewPassword { get; set; } = string.Empty;
    }

    public class ChangePasswordRequest
    {
        [Required, StringLength(128)] public string CurrentPassword { get; set; } = string.Empty;
        [Required, StringLength(128, MinimumLength = 8)] public string NewPassword { get; set; } = string.Empty;
    }

    public class UpdateProfileRequest
    {
        [Required, StringLength(150, MinimumLength = 2)] public string FullName { get; set; } = string.Empty;
        [Phone, StringLength(20)] public string? PhoneNumber { get; set; }
    }

    public class SetupAdminRequest
    {
        [Required, StringLength(200)] public string SetupToken { get; set; } = string.Empty;
        [Required, StringLength(150, MinimumLength = 2)] public string FullName { get; set; } = string.Empty;
        [Required, EmailAddress, StringLength(256)] public string Email { get; set; } = string.Empty;
        [Required, StringLength(128, MinimumLength = 8)] public string Password { get; set; } = string.Empty;
    }

    public record SetupStatusDto(bool RequiresSetup, bool SetupEnabled);
}
