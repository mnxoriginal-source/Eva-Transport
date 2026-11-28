using System.Security.Claims;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Eva_Transport_API.Controllers;
using Eva_Transport_API.Data;
using Eva_Transport_API.Hubs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Models.Identity;
using Eva_Transport_API.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace Eva_Transport_API
{
    public class Program
    {
        public static void Main(string[] args)
        {
            var builder = WebApplication.CreateBuilder(args);
            var config = builder.Configuration;

            // ── Options ──
            builder.Services.Configure<JwtOptions>(config.GetSection(JwtOptions.Section));
            builder.Services.Configure<AppOptions>(config.GetSection(AppOptions.Section));
            builder.Services.Configure<EmailOptions>(config.GetSection(EmailOptions.Section));
            builder.Services.Configure<UploadOptions>(config.GetSection(UploadOptions.Section));
            builder.Services.Configure<BootstrapOptions>(config.GetSection(BootstrapOptions.Section));
            builder.Services.Configure<GeocodingOptions>(config.GetSection(GeocodingOptions.Section));
            var jwt = config.GetSection(JwtOptions.Section).Get<JwtOptions>() ?? new JwtOptions();

            //Database
            builder.Services.AddDbContext<AppDbContext>(
                options => options.UseSqlServer(
                    builder.Configuration.GetConnectionString("DefaultConnection")));

            // ── Identity (no UI, no public registration) ──
            builder.Services.AddIdentityCore<ApplicationUser>(o =>
                {
                    o.User.RequireUniqueEmail = true;
                    o.Password.RequiredLength = 8;
                    o.Password.RequireDigit = true;
                    o.Password.RequireLowercase = true;
                    o.Password.RequireUppercase = true;
                    o.Password.RequireNonAlphanumeric = false;
                    o.Lockout.MaxFailedAccessAttempts = 5;
                    o.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
                    o.Lockout.AllowedForNewUsers = true;
                    o.SignIn.RequireConfirmedEmail = true;
                })
                .AddRoles<IdentityRole>()
                .AddEntityFrameworkStores<AppDbContext>()
                .AddSignInManager()
                .AddDefaultTokenProviders();
            builder.Services.Configure<DataProtectionTokenProviderOptions>(o => o.TokenLifespan = TimeSpan.FromHours(2));

            // ── JWT authentication ──
            builder.Services.AddAuthentication(o =>
                {
                    o.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
                    o.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
                    o.DefaultScheme = JwtBearerDefaults.AuthenticationScheme;
                })
                .AddJwtBearer(o =>
                {
                    o.MapInboundClaims = false;
                    o.TokenValidationParameters = new TokenValidationParameters
                    {
                        ValidateIssuer = true,
                        ValidIssuer = jwt.Issuer,
                        ValidateAudience = true,
                        ValidAudience = jwt.Audience,
                        ValidateIssuerSigningKey = true,
                        IssuerSigningKey = TokenService.SigningKey(jwt),
                        ValidateLifetime = true,
                        ClockSkew = TimeSpan.FromSeconds(30),
                        NameClaimType = ClaimTypes.NameIdentifier,
                        RoleClaimType = ClaimTypes.Role,
                        // Only accept the algorithm we sign with (prevents algorithm-confusion attacks).
                        ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
                        RequireExpirationTime = true,
                        RequireSignedTokens = true
                    };
                    o.Events = new JwtBearerEvents
                    {
                        // SignalR sends the token in the query string for WebSockets / SSE.
                        OnMessageReceived = ctx =>
                        {
                            var token = ctx.Request.Query["access_token"];
                            if (!string.IsNullOrEmpty(token) && ctx.HttpContext.Request.Path.StartsWithSegments(EvaHub.Path))
                                ctx.Token = token;
                            return Task.CompletedTask;
                        },
                        // Reject tokens of deactivated users or after password change / role change.
                        OnTokenValidated = async ctx =>
                        {
                            var id = ctx.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
                            var stamp = ctx.Principal?.FindFirstValue("security_stamp");
                            var cache = ctx.HttpContext.RequestServices.GetRequiredService<IUserStatusCache>();
                            if (id is null || !await cache.IsValidAsync(id, stamp, ctx.HttpContext.RequestAborted))
                                ctx.Fail("Session is no longer valid.");
                        }
                    };
                });

            // Every endpoint requires an authenticated user unless explicitly [AllowAnonymous].
            builder.Services.AddAuthorization(o => o.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

            // ── CORS (only configured origins) ──
            var origins = config.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
            builder.Services.AddCors(o => o.AddPolicy("frontend", p =>
            {
                if (origins.Length > 0) p.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod().AllowCredentials();
            }));

            // ── Rate limiting ──
            // Per client IP. Many employees can share one office/NAT IP, so keep this moderate; per-account brute force
            // is handled separately by Identity lockout (5 failed attempts → 15 min).
            var authLimit = config.GetValue("RateLimiting:AuthPermitPerMinute", 30);
            builder.Services.AddRateLimiter(o =>
            {
                o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
                string Ip(HttpContext c) => c.Connection.RemoteIpAddress?.ToString() ?? "unknown";
                string UserOrIp(HttpContext c) => c.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? Ip(c);
                o.AddPolicy(RateLimits.Auth, c => RateLimitPartition.GetFixedWindowLimiter(Ip(c), _ => new FixedWindowRateLimiterOptions { PermitLimit = authLimit, Window = TimeSpan.FromMinutes(1) }));
                o.AddPolicy(RateLimits.Refresh, c => RateLimitPartition.GetFixedWindowLimiter(Ip(c), _ => new FixedWindowRateLimiterOptions { PermitLimit = authLimit * 6, Window = TimeSpan.FromMinutes(1) }));
                o.AddPolicy(RateLimits.Gps, c => RateLimitPartition.GetFixedWindowLimiter(UserOrIp(c), _ => new FixedWindowRateLimiterOptions { PermitLimit = 120, Window = TimeSpan.FromMinutes(1) }));
                o.AddPolicy(RateLimits.Geocoding, c => RateLimitPartition.GetFixedWindowLimiter(UserOrIp(c), _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1) }));
            });

            // ── MVC, ProblemDetails, SignalR ──
            builder.Services.AddControllers()
                .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
            builder.Services.AddProblemDetails();
            builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
            builder.Services.AddSignalR().AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
            builder.Services.AddMemoryCache();
            builder.Services.AddHttpContextAccessor();
            builder.Services.Configure<ForwardedHeadersOptions>(o =>
            {
                o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
                // SECURITY: only trust X-Forwarded-* from configured reverse proxies (default: loopback only).
                // Trusting every sender would let clients spoof their IP and bypass the per-IP rate limits.
                foreach (var proxy in config.GetSection("App:TrustedProxies").Get<string[]>() ?? [])
                    if (System.Net.IPAddress.TryParse(proxy, out var ip)) o.KnownProxies.Add(ip);
            });

            // ── Application services ──
            builder.Services.AddSingleton(TimeProvider.System);
            builder.Services.AddSingleton<BusinessClock>();
            builder.Services.AddScoped<PrincipalOverride>();
            builder.Services.AddScoped<ICurrentUser, CurrentUser>();
            builder.Services.AddSingleton<ITokenService, TokenService>();
            builder.Services.AddSingleton<IUserStatusCache, UserStatusCache>();
            builder.Services.AddSingleton<IRealtime, SignalRRealtime>();
            builder.Services.AddSingleton<IFileStorage, LocalFileStorage>();
            var emailProvider = config.GetValue<string>("Email:Provider") ?? "File";
            if (emailProvider.Equals("Smtp", StringComparison.OrdinalIgnoreCase)) builder.Services.AddSingleton<IEmailSender, SmtpEmailSender>();
            else builder.Services.AddSingleton<IEmailSender, FileEmailSender>();
            builder.Services.AddScoped<IAccountEmails, AccountEmails>();
            builder.Services.AddScoped<IAuthService, AuthService>();
            builder.Services.AddScoped<IUserService, UserService>();
            builder.Services.AddScoped<ISetupService, SetupService>();
            builder.Services.AddScoped<INotificationService, NotificationService>();
            builder.Services.AddScoped<ICompanyService, CompanyService>();
            builder.Services.AddScoped<IEmployeeService, EmployeeService>();
            builder.Services.AddScoped<IVehicleService, VehicleService>();
            builder.Services.AddScoped<IDriverService, DriverService>();
            builder.Services.AddScoped<IBusTripService, BusTripService>();
            builder.Services.AddScoped<ITruckTripService, TruckTripService>();
            builder.Services.AddScoped<IReportService, ReportService>();
            builder.Services.AddScoped<IMaintenanceService, MaintenanceService>();
            builder.Services.AddScoped<IMessagingService, MessagingService>();
            builder.Services.AddScoped<ILocationService, LocationService>();
            builder.Services.AddScoped<IEtaService, EtaService>();
            builder.Services.AddScoped<IDashboardService, DashboardService>();
            builder.Services.AddHttpClient<IGeocodingService, NominatimGeocodingService>((sp, http) =>
            {
                var geo = config.GetSection(GeocodingOptions.Section).Get<GeocodingOptions>() ?? new GeocodingOptions();
                http.BaseAddress = new Uri(geo.BaseUrl);
                http.DefaultRequestHeaders.UserAgent.ParseAdd(geo.UserAgent);
                http.Timeout = TimeSpan.FromSeconds(10);
            });

            // Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
            builder.Services.AddOpenApi();

            //Swagger
            builder.Services.AddEndpointsApiExplorer();
            builder.Services.AddSwaggerGen();

            var app = builder.Build();

            // Configure the HTTP request pipeline.
            app.UseForwardedHeaders();
            app.UseExceptionHandler();
            app.UseStatusCodePages();

            if (app.Environment.IsDevelopment())
            {
                app.UseSwagger();
                app.UseSwaggerUI();
                app.MapOpenApi();
            }
            else
            {
                app.UseHsts();
            }

            if (config.GetValue("App:UseHttpsRedirection", true)) app.UseHttpsRedirection();

            app.Use(async (ctx, next) =>
            {
                ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
                ctx.Response.Headers["X-Frame-Options"] = "DENY";
                ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
                await next();
            });

            app.UseCors("frontend");
            app.UseRateLimiter();
            app.UseAuthentication();
            app.UsePasswordChangeGate();
            app.UseAuthorization();

            app.MapControllers();
            // Close real-time connections when the access token expires, so revoked/deactivated users cannot keep listening.
            app.MapHub<EvaHub>(EvaHub.Path, o => o.CloseOnAuthenticationExpiration = true);
            app.MapGet("/health", async (AppDbContext db, CancellationToken ct) =>
                await db.Database.CanConnectAsync(ct) ? Results.Ok(new { status = "Healthy" }) : Results.Problem("Database unavailable", statusCode: 503))
                .AllowAnonymous();

            Startup.InitializeAsync(app).GetAwaiter().GetResult();
            app.Run();
        }
    }

    public static class Startup
    {
        /// <summary>Optionally applies migrations (Database:ApplyMigrationsOnStartup) and ensures the five roles exist.</summary>
        public static async Task InitializeAsync(WebApplication app)
        {
            using var scope = app.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("Startup");
            if (app.Configuration.GetValue("Database:ApplyMigrationsOnStartup", false))
            {
                logger.LogInformation("Applying pending database migrations");
                await db.Database.MigrateAsync();
            }
            try
            {
                var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
                foreach (var role in Roles.All)
                    if (!await roles.RoleExistsAsync(role)) await roles.CreateAsync(new IdentityRole(role));
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Role initialisation failed. Has the database been migrated? Run: dotnet ef database update");
            }
        }
    }
}
