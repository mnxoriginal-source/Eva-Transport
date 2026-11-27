using System.Security.Claims;
using Eva_Transport_API.Models;

namespace Eva_Transport_API.Infrastructure
{
    public static class EvaClaims
    {
        public const string CompanyId = "company_id";
        public const string EmployeeId = "employee_id";
        public const string BusDriverId = "bus_driver_id";
        public const string TruckDriverId = "truck_driver_id";
        public const string FullName = "name";
    }

    public interface ICurrentUser
    {
        string UserId { get; }
        string Role { get; }
        int? CompanyId { get; }
        int? EmployeeId { get; }
        int? BusDriverId { get; }
        int? TruckDriverId { get; }
        bool IsAdmin { get; }
        bool IsSupervisor { get; }
        bool IsManager { get; }

        /// <summary>Throws 403 unless the caller is an admin or belongs to <paramref name="companyId"/>.</summary>
        void EnsureCompany(int companyId);

        /// <summary>Company filter to apply to queries: admins get the requested value (null = all), others always their own company.</summary>
        int? ScopeCompany(int? requested);

        /// <summary>Company to write to: admins must pass one, others always get their own company.</summary>
        int RequireWriteCompany(int? requested);
    }

    /// <summary>Lets SignalR hub invocations supply the connection's principal (there is no per-invocation HttpContext).</summary>
    public sealed class PrincipalOverride
    {
        public ClaimsPrincipal? Principal { get; set; }
    }

    /// <summary>Reads identity data from the validated JWT. Never trusts request bodies for identity or role.</summary>
    public sealed class CurrentUser(IHttpContextAccessor accessor, PrincipalOverride over) : ICurrentUser
    {
        private ClaimsPrincipal Principal => over.Principal ?? accessor.HttpContext?.User ?? throw new UnauthorizedException("Not authenticated.");

        public string UserId => Principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? throw new UnauthorizedException("Not authenticated.");
        public string Role => Principal.FindFirstValue(ClaimTypes.Role) ?? string.Empty;
        public int? CompanyId => Int(EvaClaims.CompanyId);
        public int? EmployeeId => Int(EvaClaims.EmployeeId);
        public int? BusDriverId => Int(EvaClaims.BusDriverId);
        public int? TruckDriverId => Int(EvaClaims.TruckDriverId);
        public bool IsAdmin => Principal.IsInRole(Roles.Admin);
        public bool IsSupervisor => Principal.IsInRole(Roles.Supervisor);
        public bool IsManager => IsAdmin || IsSupervisor;

        public void EnsureCompany(int companyId)
        {
            if (IsAdmin) return;
            if (CompanyId != companyId) throw new ForbiddenException("This record belongs to another company.");
        }

        public int? ScopeCompany(int? requested)
        {
            if (IsAdmin) return requested;
            return CompanyId ?? throw new ForbiddenException("Your account is not linked to a company.");
        }

        public int RequireWriteCompany(int? requested)
        {
            if (IsAdmin) return requested ?? throw new BadRequestException("companyId is required.");
            var own = CompanyId ?? throw new ForbiddenException("Your account is not linked to a company.");
            if (requested.HasValue && requested.Value != own) throw new ForbiddenException("You cannot write records for another company.");
            return own;
        }

        private int? Int(string type) => int.TryParse(Principal.FindFirstValue(type), out var v) ? v : null;
    }
}
