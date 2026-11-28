using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Eva_Transport_API.Data;
using Eva_Transport_API.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Eva_Transport_API.Tests
{
    /// <summary>Captures outgoing emails so tests can follow password-reset links.</summary>
    public sealed class CapturingEmailSender : IEmailSender
    {
        public ConcurrentQueue<(string To, string Subject, string Body)> Sent { get; } = new();

        public Task SendAsync(string toEmail, string toName, string subject, string htmlBody, CancellationToken ct = default)
        {
            Sent.Enqueue((toEmail, subject, htmlBody));
            return Task.CompletedTask;
        }

        public string LastBodyFor(string email) => Sent.Where(m => m.To == email).Select(m => m.Body).LastOrDefault()
            ?? throw new InvalidOperationException("No email was sent to " + email);
    }

    /// <summary>
    /// Boots the real API against a brand-new SQL Server database created by running the real migrations,
    /// then drops it. Requires a local SQL Server (override with EVA_TEST_SQLSERVER).
    /// </summary>
    public sealed class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
    {
        public const string SetupToken = "test-setup-token-123";
        public const string AdminEmail = "admin@eva.test";
        public const string AdminPassword = "Admin#Pass123";

        private readonly string _dbName = "Eva_Transport_Tests_" + Guid.NewGuid().ToString("N")[..10];
        public string UploadsDirectory => _uploads;
        private readonly string _uploads = Path.Combine(Path.GetTempPath(), "eva-tests-" + Guid.NewGuid().ToString("N"));
        public CapturingEmailSender Emails { get; } = new();

        public string ConnectionString =>
            $"Server={Environment.GetEnvironmentVariable("EVA_TEST_SQLSERVER") ?? "localhost"};Database={_dbName};Integrated Security=True;Encrypt=True;Trust Server Certificate=True";

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:DefaultConnection", ConnectionString);
            builder.UseSetting("Jwt:SigningKey", "integration-tests-signing-key-0123456789-abcdefghijkl");
            builder.UseSetting("Jwt:RefreshCookieSecure", "false");
            builder.UseSetting("Bootstrap:SetupToken", SetupToken);
            builder.UseSetting("App:UseHttpsRedirection", "false");
            builder.UseSetting("App:FrontendBaseUrl", "http://frontend.test");
            builder.UseSetting("RateLimiting:AuthPermitPerMinute", "10000");
            builder.UseSetting("Database:ApplyMigrationsOnStartup", "true");
            builder.UseSetting("Uploads:Directory", _uploads);
            builder.ConfigureTestServices(s =>
            {
                s.RemoveAll<IEmailSender>();
                s.AddSingleton<IEmailSender>(Emails);
            });
        }

        public async Task InitializeAsync()
        {
            _ = Services; // boot host → migrations + roles
            var client = CreateClient();
            var res = await client.PostAsJsonAsync("/api/setup/admin", new { setupToken = SetupToken, fullName = "System Admin", email = AdminEmail, password = AdminPassword });
            if (res.StatusCode != HttpStatusCode.NoContent) throw new InvalidOperationException("Admin setup failed: " + await res.Content.ReadAsStringAsync());
        }

        async Task IAsyncLifetime.DisposeAsync()
        {
            using (var scope = Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                await db.Database.EnsureDeletedAsync();
            }
            await base.DisposeAsync();
            try { Directory.Delete(_uploads, true); } catch { /* ignore */ }
        }

        public HttpClient Client() => CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true, AllowAutoRedirect = false });

        public async Task<HttpClient> LoginAsync(string email, string password)
        {
            var c = Client();
            var res = await c.PostAsJsonAsync("/api/auth/login", new { email, password });
            await res.EnsureOk();
            var body = await res.Json();
            c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.GetProperty("accessToken").GetString());
            return c;
        }

        public Task<HttpClient> AdminAsync() => LoginAsync(AdminEmail, AdminPassword);

        /// <summary>Password the administrator gives a new non-admin account (must be changed at first sign-in).</summary>
        public const string TempPassword = "Temp#Pass123";
        /// <summary>Password the person chooses at first sign-in.</summary>
        public const string UserPassword = "User#Pass123";

        /// <summary>Admin creates an ADMIN account with email + password (admins are not forced to change it).</summary>
        public async Task<(HttpClient Client, string UserId)> CreateUserAsync(HttpClient admin, string role, int? companyId, string password = UserPassword)
        {
            if (role != "Admin") throw new ArgumentException("Use the employee / driver endpoints (or CreateAccountAsync) for non-admin accounts.");
            var email = $"admin-{Guid.NewGuid():N}@eva.test";
            var res = await admin.PostAsJsonAsync("/api/users", new { role, fullName = "Second Admin", email, password, companyId });
            await res.EnsureStatus(HttpStatusCode.Created);
            var user = await res.Json();
            return (await LoginAsync(email, password), user.GetProperty("id").GetString()!);
        }

        /// <summary>First sign-in of a non-admin: log in with the administrator's password, then replace it – like a real user.</summary>
        public async Task<HttpClient> SignInFirstTimeAsync(string email, string tempPassword = TempPassword, string newPassword = UserPassword)
        {
            var c = Client();
            var res = await c.PostAsJsonAsync("/api/auth/login", new { email, password = tempPassword });
            await res.EnsureOk();
            var body = await res.Json();
            if (!body.GetProperty("user").GetProperty("mustChangePassword").GetBoolean()) throw new InvalidOperationException("Expected a first-login password change.");
            c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.GetProperty("accessToken").GetString());
            var changed = await c.PostAsJsonAsync("/api/auth/change-password", new { currentPassword = tempPassword, newPassword });
            await changed.EnsureOk();
            var after = await changed.Json();
            c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", after.GetProperty("accessToken").GetString());
            return c;
        }

        /// <summary>
        /// Seeds a LEGACY Supervisor directly in the test database. The API no longer creates Supervisors
        /// (merged into Admin), but the backend still enforces company-scoped permissions for any legacy
        /// account, so those code paths keep their tests.
        /// </summary>
        public async Task<(HttpClient Client, string UserId)> CreateLegacySupervisorAsync(int companyId, string password = "User#Pass123")
        {
            var email = $"legacy-supervisor-{Guid.NewGuid():N}@eva.test";
            using (var scope = Services.CreateScope())
            {
                var users = scope.ServiceProvider.GetRequiredService<Microsoft.AspNetCore.Identity.UserManager<Eva_Transport_API.Models.Identity.ApplicationUser>>();
                var u = new Eva_Transport_API.Models.Identity.ApplicationUser { UserName = email, Email = email, FullName = "Legacy Supervisor", CompanyId = companyId, EmailConfirmed = true };
                var r = await users.CreateAsync(u, password);
                if (!r.Succeeded) throw new InvalidOperationException(string.Join(" ", r.Errors.Select(e => e.Description)));
                await users.AddToRoleAsync(u, "Supervisor");
                return (await LoginAsync(email, password), u.Id);
            }
        }

    }

    [CollectionDefinition("api")]
    public sealed class ApiCollection : ICollectionFixture<ApiFactory>;

    public static class HttpExtensions
    {
        public static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

        public static async Task<JsonElement> Json(this HttpResponseMessage res)
        {
            var text = await res.Content.ReadAsStringAsync();
            return JsonDocument.Parse(string.IsNullOrEmpty(text) ? "null" : text).RootElement.Clone();
        }

        public static Task EnsureOk(this HttpResponseMessage res) => res.EnsureStatus(HttpStatusCode.OK);

        public static async Task EnsureStatus(this HttpResponseMessage res, HttpStatusCode expected)
        {
            if (res.StatusCode != expected)
                throw new Xunit.Sdk.XunitException($"Expected {(int)expected} but got {(int)res.StatusCode} for {res.RequestMessage?.Method} {res.RequestMessage?.RequestUri}: {await res.Content.ReadAsStringAsync()}");
        }

        public static async Task<JsonElement> PostOk(this HttpClient c, string url, object body, HttpStatusCode expected = HttpStatusCode.OK)
        {
            var res = await c.PostAsJsonAsync(url, body, JsonOpts);
            await res.EnsureStatus(expected);
            return await res.Json();
        }

        public static async Task<JsonElement> GetOk(this HttpClient c, string url)
        {
            var res = await c.GetAsync(url);
            await res.EnsureOk();
            return await res.Json();
        }

        public static int Id(this JsonElement e) => e.GetProperty("id").GetInt32();
    }
}
