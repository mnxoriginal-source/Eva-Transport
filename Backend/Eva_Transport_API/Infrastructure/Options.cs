namespace Eva_Transport_API.Infrastructure
{
    public class JwtOptions
    {
        public const string Section = "Jwt";
        public string Issuer { get; set; } = "EvaTransport";
        public string Audience { get; set; } = "EvaTransport.Client";
        /// <summary>HMAC-SHA256 key, at least 32 bytes. Must come from secrets / environment in production.</summary>
        public string SigningKey { get; set; } = string.Empty;
        public int AccessTokenMinutes { get; set; } = 15;
        public int RefreshTokenDays { get; set; } = 7;
        public string RefreshCookieName { get; set; } = "eva_refresh";
        /// <summary>Must be true in production (HTTPS).</summary>
        public bool RefreshCookieSecure { get; set; } = true;
        /// <summary>Lax, Strict or None (None requires Secure; use when frontend and API are on different sites).</summary>
        public string RefreshCookieSameSite { get; set; } = "Lax";
    }

    public class AppOptions
    {
        public const string Section = "App";
        /// <summary>Public URL of the React frontend; used to build links in emails.</summary>
        public string FrontendBaseUrl { get; set; } = "http://localhost:8080";
        public int InvitationExpiryHours { get; set; } = 72;
        /// <summary>IANA or Windows time-zone id used for business days ("today", daily statistics). Default: Egypt.</summary>
        public string TimeZone { get; set; } = "Africa/Cairo";
    }

    public class EmailOptions
    {
        public const string Section = "Email";
        /// <summary>"Smtp" or "File" (development: writes .eml files to <see cref="PickupDirectory"/>).</summary>
        public string Provider { get; set; } = "File";
        public string FromAddress { get; set; } = "no-reply@evatransport.local";
        public string FromName { get; set; } = "EVA Transport";
        public string PickupDirectory { get; set; } = "App_Data/emails";
        public string SmtpHost { get; set; } = string.Empty;
        public int SmtpPort { get; set; } = 587;
        /// <summary>"StartTls", "SslOnConnect" or "None".</summary>
        public string SmtpSecurity { get; set; } = "StartTls";
        public string? SmtpUser { get; set; }
        public string? SmtpPassword { get; set; }
    }

    public class UploadOptions
    {
        public const string Section = "Uploads";
        public string Directory { get; set; } = "App_Data/uploads";
        public long MaxFileBytes { get; set; } = 10 * 1024 * 1024;
        public int MaxFilesPerReport { get; set; } = 10;
    }

    public class BootstrapOptions
    {
        public const string Section = "Bootstrap";
        /// <summary>One-time secret required by POST /api/setup/admin. Leave empty to disable the endpoint.</summary>
        public string? SetupToken { get; set; }
    }

    public class GeocodingOptions
    {
        public const string Section = "Geocoding";
        public string BaseUrl { get; set; } = "https://nominatim.openstreetmap.org/";
        /// <summary>Nominatim requires an identifying User-Agent.</summary>
        public string UserAgent { get; set; } = "EvaTransport/1.0";
        public string? Email { get; set; }
    }
}
