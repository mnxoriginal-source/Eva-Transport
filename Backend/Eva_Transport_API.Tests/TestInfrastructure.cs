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
    /// <summary>Captures outgoing emails so tests can follow invitation / reset links.</summary>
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

        /// <summary>Admin creates the account, the invitation email is followed and a password is set — exactly like a real user.</summary>
        public async Task<(HttpClient Client, string UserId)> CreateUserAsync(HttpClient admin, string role, int? companyId,
            int? employeeId = null, int? busDriverId = null, int? truckDriverId = null, string password = "User#Pass123")
        {
            var email = $"{role.ToLowerInvariant()}-{Guid.NewGuid():N}@eva.test";
            var res = await admin.PostAsJsonAsync("/api/users", new { fullName = role + " User", email, role, companyId, employeeId, busDriverId, truckDriverId });
            await res.EnsureStatus(HttpStatusCode.Created);
            var user = await res.Json();
            var token = InvitationToken(email);
            var anon = Client();
            (await anon.PostAsJsonAsync("/api/auth/invitations/accept", new { token, password })).EnsureSuccessStatusCode();
            return (await LoginAsync(email, password), user.GetProperty("id").GetString()!);
        }

        public string InvitationToken(string email)
        {
            var body = Emails.LastBodyFor(email);
            var m = Regex.Match(body, "accept-invitation\\?token=([^\"&<\\s]+)");
            if (!m.Success) throw new InvalidOperationException("No invitation link in email");
            return Uri.UnescapeDataString(m.Groups[1].Value);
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
