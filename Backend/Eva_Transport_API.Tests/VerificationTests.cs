using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Eva_Transport_API.Data;
using Eva_Transport_API.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Eva_Transport_API.Tests
{
    /// <summary>Unit tests for the Egypt business-day calculation (no database).</summary>
    public sealed class BusinessClockTests
    {
        private static readonly TimeZoneInfo Cairo = BusinessClock.Resolve("Africa/Cairo");

        [Fact]
        public void Winter_day_starts_at_local_midnight_utc_plus_2()
        {
            // 2026-11-27 23:30 UTC = 2026-11-28 01:30 in Cairo → business day 28 Nov.
            var (start, end) = BusinessClock.DayWindow(new DateTime(2026, 11, 27, 23, 30, 0, DateTimeKind.Utc), Cairo);
            Assert.Equal(new DateTime(2026, 11, 27, 22, 0, 0, DateTimeKind.Utc), start);
            Assert.Equal(new DateTime(2026, 11, 28, 22, 0, 0, DateTimeKind.Utc), end);
            Assert.Equal(DateTimeKind.Utc, start.Kind);
        }

        [Fact]
        public void Summer_day_uses_egypt_daylight_saving_utc_plus_3()
        {
            var (start, end) = BusinessClock.DayWindow(new DateTime(2026, 7, 15, 21, 30, 0, DateTimeKind.Utc), Cairo);
            Assert.Equal(new DateTime(2026, 7, 15, 21, 0, 0, DateTimeKind.Utc), start); // 16 Jul 00:00 local
            Assert.Equal(new DateTime(2026, 7, 16, 21, 0, 0, DateTimeKind.Utc), end);
        }

        [Fact]
        public void Offsets_and_previous_days()
        {
            var now = new DateTime(2026, 11, 28, 10, 0, 0, DateTimeKind.Utc);
            var (y, _) = BusinessClock.DayWindow(now, Cairo, -1);
            Assert.Equal(new DateTime(2026, 11, 26, 22, 0, 0, DateTimeKind.Utc), y);
            Assert.Throws<InvalidOperationException>(() => BusinessClock.Resolve("Not/AZone"));
        }
    }

    [Collection("api")]
    public sealed class VerificationTests(ApiFactory f)
    {
        private AppDbContext Db(out IServiceScope scope)
        {
            scope = f.Services.CreateScope();
            return scope.ServiceProvider.GetRequiredService<AppDbContext>();
        }

        // ───────────── Authentication ─────────────

        [Fact]
        public async Task Expired_invitation_cannot_be_used_and_resend_issues_a_working_link()
        {
            var admin = await f.AdminAsync();
            var email = $"expired-{Guid.NewGuid():N}@eva.test";
            var u = await admin.PostOk("/api/users", new { fullName = "Expired Invite", email, role = "Admin" }, HttpStatusCode.Created);
            var userId = u.GetProperty("id").GetString()!;
            var token = f.InvitationToken(email);

            using (var db = Db(out var scope))
            using (scope)
                await db.AccountInvitations.Where(i => i.UserId == userId).ExecuteUpdateAsync(s => s.SetProperty(i => i.ExpiresAt, DateTime.UtcNow.AddMinutes(-1)));

            Assert.Equal(HttpStatusCode.BadRequest, (await f.Client().PostAsJsonAsync("/api/auth/invitations/validate", new { token })).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest, (await f.Client().PostAsJsonAsync("/api/auth/invitations/accept", new { token, password = "Valid#Pass12" })).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await f.Client().PostAsJsonAsync("/api/auth/login", new { email, password = "Valid#Pass12" })).StatusCode);

            await admin.PostOk($"/api/users/{userId}/resend-invitation", new { });
            var fresh = f.InvitationToken(email);
            (await f.Client().PostAsJsonAsync("/api/auth/invitations/accept", new { token = fresh, password = "Valid#Pass12" })).EnsureSuccessStatusCode();
            await f.LoginAsync(email, "Valid#Pass12");
        }

        [Fact]
        public async Task Deleted_user_loses_access_immediately_and_is_removed_from_the_database()
        {
            var admin = await f.AdminAsync();
            var company = (await admin.PostOk("/api/companies", new { name = "Del Co " + Guid.NewGuid().ToString("N")[..6], address = "Giza", phone = "0201111111" }, HttpStatusCode.Created)).Id();
            var (client, userId) = await f.CreateUserAsync(admin, "Supervisor", company);
            var email = (await admin.GetOk("/api/users/" + userId)).GetProperty("email").GetString()!;
            await client.GetOk("/api/auth/me");

            Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync("/api/users/" + userId)).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/api/auth/refresh", null)).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await f.Client().PostAsJsonAsync("/api/auth/login", new { email, password = "User#Pass123" })).StatusCode);

            using var db = Db(out var scope);
            using (scope)
            {
                Assert.False(await db.Users.AnyAsync(x => x.Id == userId));
                Assert.False(await db.RefreshTokens.AnyAsync(x => x.UserId == userId));
                Assert.False(await db.UserRoles.AnyAsync(x => x.UserId == userId));
            }
        }

        [Fact]
        public async Task Logout_all_revokes_every_session_and_tokens_are_stored_hashed()
        {
            var a = f.Client();
            var b = f.Client();
            foreach (var c in new[] { a, b })
            {
                var r = await c.PostAsJsonAsync("/api/auth/login", new { email = ApiFactory.AdminEmail, password = ApiFactory.AdminPassword });
                await r.EnsureOk();
                c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", (await r.Json()).GetProperty("accessToken").GetString());
            }
            var raw = (await a.PostAsync("/api/auth/refresh", null)).Headers.GetValues("Set-Cookie").First(x => x.StartsWith("eva_refresh="));
            var rawToken = raw.Split(';')[0]["eva_refresh=".Length..];
            using (var db = Db(out var scope))
            using (scope)
                Assert.False(await db.RefreshTokens.AnyAsync(t => t.TokenHash == rawToken)); // only the hash is stored

            Assert.Equal(HttpStatusCode.NoContent, (await a.PostAsync("/api/auth/logout-all", null)).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await a.PostAsync("/api/auth/refresh", null)).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await b.PostAsync("/api/auth/refresh", null)).StatusCode);
        }

        [Fact]
        public async Task Unsigned_and_wrong_key_tokens_are_rejected()
        {
            static string B64(string s) => Convert.ToBase64String(Encoding.UTF8.GetBytes(s)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
            var payload = B64("{\"http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier\":\"x\",\"http://schemas.microsoft.com/ws/2008/06/identity/claims/role\":\"Admin\",\"iss\":\"EvaTransport\",\"aud\":\"EvaTransport.Client\",\"exp\":4102444800}");
            var none = B64("{\"alg\":\"none\",\"typ\":\"JWT\"}") + "." + payload + ".";
            var wrongKey = B64("{\"alg\":\"HS256\",\"typ\":\"JWT\"}") + "." + payload + "." + B64("not-a-real-signature");
            foreach (var tok in new[] { none, wrongKey })
            {
                var c = f.Client();
                c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tok);
                Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/users")).StatusCode);
            }
        }

        [Fact]
        public void Forwarded_headers_are_only_trusted_from_loopback_by_default()
        {
            // If arbitrary senders were trusted, clients could spoof X-Forwarded-For and bypass per-IP rate limits.
            var o = f.Services.GetRequiredService<Microsoft.Extensions.Options.IOptions<Microsoft.AspNetCore.Builder.ForwardedHeadersOptions>>().Value;
            Assert.All(o.KnownProxies, p => Assert.True(IPAddress.IsLoopback(p), $"untrusted proxy {p}"));
            Assert.All(o.KnownIPNetworks, n => Assert.True(IPAddress.IsLoopback(n.BaseAddress), $"untrusted network {n.BaseAddress}/{n.PrefixLength}"));
            Assert.NotEmpty(o.KnownIPNetworks.Cast<object>().Concat(o.KnownProxies.Cast<object>()));
        }

        // ───────────── Roles & company isolation ─────────────

        [Fact]
        public async Task Every_role_is_isolated_from_another_companys_data()
        {
            var a = await Scenario.CreateAsync(f);
            var b = await Scenario.CreateAsync(f);
            var bBusTrip = await b.CreateBusTripAsync(DateTime.UtcNow.AddDays(5), b.Employee1Id);
            var bTruckTrip = (await b.Supervisor.PostOk("/api/truck-trips", new { truckId = b.TruckId, truckDriverId = b.TruckDriverId, startTime = DateTime.UtcNow.AddDays(5), endTime = DateTime.UtcNow.AddDays(5).AddHours(1) }, HttpStatusCode.Created)).Id();
            var bReport = (await b.BusDriver.PostOk("/api/reports", new { type = "BusMaintenance", title = "B report", description = "Company B only", busId = b.BusId }, HttpStatusCode.Created)).GetProperty("report").Id();
            var bMaint = (await b.Supervisor.GetOk("/api/maintenance/bus")).GetProperty("items")[0].Id();
            var bConv = (await b.Employee1.PostOk("/api/conversations", new { participantUserIds = new[] { b.BusDriverUserId }, message = "secret" })).Id();

            var targets = new[]
            {
                $"/api/companies/{b.CompanyId}", $"/api/employees/{b.Employee1Id}", $"/api/buses/{b.BusId}", $"/api/trucks/{b.TruckId}",
                $"/api/bus-drivers/{b.BusDriverId}", $"/api/truck-drivers/{b.TruckDriverId}", $"/api/bus-trips/{bBusTrip}", $"/api/truck-trips/{bTruckTrip}",
                $"/api/reports/{bReport}", $"/api/maintenance/bus/{bMaint}", $"/api/conversations/{bConv}/messages", $"/api/conversations/{bConv}",
                $"/api/locations/bus/{b.BusId}/history", $"/api/users/{b.SupervisorUserId}",
            };
            var roles = new (string Name, HttpClient Client)[] { ("Supervisor", a.Supervisor), ("BusDriver", a.BusDriver), ("TruckDriver", a.TruckDriver), ("Employee", a.Employee1) };
            foreach (var (name, client) in roles)
                foreach (var url in targets)
                {
                    var res = await client.GetAsync(url);
                    Assert.True(res.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.NotFound,
                        $"{name} GET {url} returned {(int)res.StatusCode}: {await res.Content.ReadAsStringAsync()}");
                }

            // List endpoints never leak B's records to A's users.
            var lists = new[] { "/api/employees?pageSize=100", "/api/buses?pageSize=100", "/api/trucks?pageSize=100", "/api/bus-trips?pageSize=100", "/api/truck-trips?pageSize=100", "/api/reports?pageSize=100", "/api/maintenance/bus?pageSize=100", "/api/companies?pageSize=100" };
            foreach (var (name, client) in roles)
                foreach (var url in lists)
                {
                    var res = await client.GetAsync(url);
                    if (res.StatusCode != HttpStatusCode.OK) continue; // role not allowed at all = fine
                    foreach (var item in (await res.Json()).GetProperty("items").EnumerateArray())
                        if (item.TryGetProperty("companyId", out var cid))
                            Assert.True(cid.GetInt32() == a.CompanyId, $"{name} {url} leaked company {cid}");
                        else if (url.StartsWith("/api/companies"))
                            Assert.Equal(a.CompanyId, item.Id());
                }

            var mapForA = await a.Supervisor.GetOk("/api/locations/map");
            Assert.DoesNotContain(mapForA.GetProperty("vehicles").EnumerateArray(), v => v.GetProperty("companyId").GetInt32() == b.CompanyId);
            var contacts = await a.Supervisor.GetOk("/api/conversations/contacts");
            Assert.DoesNotContain(contacts.EnumerateArray(), c => c.GetProperty("companyId").ValueKind == JsonValueKind.Number && c.GetProperty("companyId").GetInt32() == b.CompanyId);

            // Write attempts against B are refused for every role.
            foreach (var (name, client) in roles)
            {
                var put = await client.PutAsJsonAsync($"/api/employees/{b.Employee1Id}", new { name = "Hijack", phone = "0101010101", pickupLocation = "Xyz" });
                Assert.True(put.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.NotFound, $"{name} PUT employee: {(int)put.StatusCode}");
                var status = await client.PatchAsJsonAsync($"/api/bus-trips/{bBusTrip}/status", new { status = "Cancelled" }, HttpExtensions.JsonOpts);
                Assert.True(status.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.NotFound, $"{name} PATCH trip: {(int)status.StatusCode}");
                var gps = await client.PostAsJsonAsync("/api/locations", new { vehicleType = "Bus", vehicleId = b.BusId, latitude = 30, longitude = 31 }, HttpExtensions.JsonOpts);
                Assert.True(gps.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.NotFound, $"{name} POST gps: {(int)gps.StatusCode}");
                var send = await client.PostAsJsonAsync($"/api/conversations/{bConv}/messages", new { content = "intrude" });
                Assert.True(send.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.NotFound, $"{name} POST message: {(int)send.StatusCode}");
            }
        }

        [Fact]
        public async Task Role_permission_matrix_for_writes()
        {
            var s = await Scenario.CreateAsync(f);
            var start = DateTime.UtcNow.AddDays(9);
            object busTrip = new { busId = s.BusId, startTime = start, endTime = start.AddHours(1), employeeIds = Array.Empty<int>() };
            object emp = new { name = "Perm Test", phone = "0101010101", pickupLocation = "Maadi" };
            object bus = new { plateNumber = "PERM-" + Guid.NewGuid().ToString("N")[..5], capacity = 10 };
            object user = new { fullName = "Perm", email = $"perm-{Guid.NewGuid():N}@eva.test", role = "Employee" };

            async Task Expect(HttpClient c, string url, object body, params HttpStatusCode[] ok)
            {
                var res = await c.PostAsJsonAsync(url, body, HttpExtensions.JsonOpts);
                Assert.True(ok.Contains(res.StatusCode), $"POST {url} → {(int)res.StatusCode}: {await res.Content.ReadAsStringAsync()}");
            }

            // Supervisor: manages employees and trips of own company; not fleet, drivers, users, companies.
            await Expect(s.Supervisor, "/api/employees", emp, HttpStatusCode.Created);
            await Expect(s.Supervisor, "/api/bus-trips", busTrip, HttpStatusCode.Created);
            await Expect(s.Supervisor, "/api/buses", bus, HttpStatusCode.Forbidden);
            await Expect(s.Supervisor, "/api/bus-drivers", new { name = "X", type = "D", licenseNumber = "LX-1", phone = "0101010101" }, HttpStatusCode.Forbidden);
            await Expect(s.Supervisor, "/api/users", user, HttpStatusCode.Forbidden);
            await Expect(s.Supervisor, "/api/companies", new { name = "X", address = "Y", phone = "0101010101" }, HttpStatusCode.Forbidden);
            // Drivers / employees cannot manage anything.
            foreach (var c in new[] { s.BusDriver, s.TruckDriver, s.Employee1 })
            {
                await Expect(c, "/api/employees", emp, HttpStatusCode.Forbidden);
                await Expect(c, "/api/bus-trips", busTrip, HttpStatusCode.Forbidden);
                await Expect(c, "/api/buses", bus, HttpStatusCode.Forbidden);
                await Expect(c, "/api/users", user, HttpStatusCode.Forbidden);
                await Expect(c, "/api/notifications/broadcast", new { title = "Hi there", message = "All" }, HttpStatusCode.Forbidden);
            }
            // Role-specific reads.
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Employee1.GetAsync("/api/buses")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.BusDriver.GetAsync("/api/trucks")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.TruckDriver.GetAsync("/api/employees")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.BusDriver.GetAsync("/api/dashboard/truck-driver")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Supervisor.GetAsync("/api/dashboard/system-status")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Supervisor.DeleteAsync($"/api/reports/{0}")).StatusCode);
            // Supervisor broadcast reaches only own company.
            var sent = await s.Supervisor.PostOk("/api/notifications/broadcast", new { title = "Shift change", message = "Tomorrow", companyId = 999999 });
            Assert.Equal(3, sent.GetProperty("recipients").GetInt32()); // bus driver, truck driver, employee of own company
        }

        // ───────────── CRUD persistence (checked directly in SQL Server) ─────────────

        [Fact]
        public async Task All_crud_operations_persist_in_sql_server()
        {
            var s = await Scenario.CreateAsync(f);
            using var db = Db(out var scope);
            using (scope)
            {
                // Created by Scenario through the API:
                var company = await db.Companies.AsNoTracking().SingleAsync(c => c.Id == s.CompanyId);
                Assert.Equal("Cairo", company.Address);
                var busRow = await db.Buses.AsNoTracking().Include(b => b.busDrivers).SingleAsync(b => b.Id == s.BusId);
                Assert.Equal(30, busRow.Capacity);
                Assert.Equal(s.BusDriverId, busRow.busDrivers!.Single().Id); // BusBusDriver join row
                Assert.Equal(s.CompanyId, (await db.BusDrivers.AsNoTracking().SingleAsync(d => d.Id == s.BusDriverId)).CompanyId);
                Assert.Equal(s.CompanyId, (await db.TruckDrivers.AsNoTracking().SingleAsync(d => d.Id == s.TruckDriverId)).CompanyId);
                Assert.Equal(30.06, (await db.Employees.AsNoTracking().SingleAsync(e => e.Id == s.Employee1Id)).PickupLatitude);
                var empUser = await db.Users.AsNoTracking().SingleAsync(u => u.Id == s.Employee1UserId);
                Assert.Equal(s.Employee1Id, empUser.EmployeeId);
                Assert.True(empUser.EmailConfirmed);
                Assert.NotNull(empUser.PasswordHash);
                Assert.DoesNotContain("User#Pass123", empUser.PasswordHash);

                // Update company, truck, driver, employee.
                await (await s.Admin.PutAsJsonAsync($"/api/companies/{s.CompanyId}", new { name = $"Renamed {s.CompanyId}-{Guid.NewGuid():N}"[..30], address = "Alexandria", phone = "0301234567", isActive = true })).EnsureOk();
                await (await s.Admin.PutAsJsonAsync($"/api/trucks/{s.TruckId}", new { plateNumber = $"UPD-{s.TruckId}-X", capacity = 8000, model = "MAN", isActive = false, driverIds = Array.Empty<int>() })).EnsureOk();
                await (await s.Admin.PutAsJsonAsync($"/api/bus-drivers/{s.BusDriverId}", new { name = "Renamed Driver", type = "E", licenseNumber = $"NEW-{s.BusDriverId}-{s.CompanyId}", phone = "01299999999", isActive = true })).EnsureOk();
                await (await s.Supervisor.PutAsJsonAsync($"/api/employees/{s.Employee2Id}", new { name = "Mona Updated", phone = "01100000002", pickupLocation = "Zamalek", department = "HR", isActive = true })).EnsureOk();
                db.ChangeTracker.Clear();
                Assert.Equal("Alexandria", (await db.Companies.SingleAsync(c => c.Id == s.CompanyId)).Address);
                var truck = await db.Trucks.Include(t => t.truckDrivers).SingleAsync(t => t.Id == s.TruckId);
                Assert.Equal((8000, "MAN", false, 0), (truck.Capacity, truck.Model, truck.Status, truck.truckDrivers!.Count));
                Assert.Equal("Renamed Driver", (await db.BusDrivers.SingleAsync(d => d.Id == s.BusDriverId)).Name);
                var mona = await db.Employees.SingleAsync(e => e.Id == s.Employee2Id);
                Assert.Equal(("Mona Updated", "Zamalek", "HR"), (mona.Name, mona.PickupLocation, mona.Department));

                // Trip with ordered employees, then update and delete.
                var tripId = await s.CreateBusTripAsync(DateTime.UtcNow.AddDays(2), s.Employee2Id, s.Employee1Id);
                var rows = await db.BusTripEmployees.AsNoTracking().Where(x => x.BusTripId == tripId).OrderBy(x => x.PickupOrder).ToListAsync();
                Assert.Equal(new[] { s.Employee2Id, s.Employee1Id }, rows.Select(r => r.EmployeeId));
                Assert.True(await db.Notifications.AnyAsync(n => n.UserId == s.BusDriverUserId && n.EntityType == "BusTrip" && n.EntityId == tripId.ToString()));
                var t0 = DateTime.UtcNow.AddDays(3);
                await (await s.Supervisor.PutAsJsonAsync($"/api/bus-trips/{tripId}", new { busId = s.BusId, busDriverId = s.BusDriverId, startTime = t0, endTime = t0.AddHours(2), routeName = "Evening", employeeIds = new[] { s.Employee1Id } })).EnsureOk();
                db.ChangeTracker.Clear();
                var trip = await db.BusTrips.Include(x => x.tripEmployees).SingleAsync(x => x.Id == tripId);
                Assert.Equal("Evening", trip.RouteName);
                Assert.Single(trip.tripEmployees!);
                Assert.Equal(DateTimeKind.Utc, trip.StartTime.Kind);
                Assert.Equal(HttpStatusCode.NoContent, (await s.Supervisor.DeleteAsync($"/api/bus-trips/{tripId}")).StatusCode);
                Assert.False(await db.BusTrips.AnyAsync(x => x.Id == tripId));
                Assert.False(await db.BusTripEmployees.AnyAsync(x => x.BusTripId == tripId));

                // Truck trip.
                var tt = (await s.Supervisor.PostOk("/api/truck-trips", new { truckId = s.TruckId, startTime = DateTime.UtcNow.AddDays(4), endTime = DateTime.UtcNow.AddDays(4).AddHours(1), cargoDescription = "Steel" }, HttpStatusCode.BadRequest));
                // (truck was deactivated above → creating a trip on it is correctly refused)

                // Maintenance work order create/update/delete.
                var m = await s.BusDriver.PostOk("/api/maintenance/bus", new { vehicleId = s.BusId, issueDescription = "Wipers broken", priority = "Low" });
                await (await s.Supervisor.PutAsJsonAsync($"/api/maintenance/bus/{m.Id()}", new { issueDescription = "Wipers broken", priority = "High", status = "Completed", resolutionNotes = "Replaced" }, HttpExtensions.JsonOpts)).EnsureOk();
                db.ChangeTracker.Clear();
                var wo = await db.BusReports.SingleAsync(x => x.Id == m.Id());
                Assert.Equal(("Completed", "High", false, "Replaced"), (wo.MaintenanceStatus.ToString(), wo.Priority.ToString(), wo.Status, wo.ResolutionNotes));
                Assert.NotNull(wo.CompletedAt);
                Assert.Equal(s.BusDriverUserId, wo.CreatedByUserId);
                Assert.Equal(HttpStatusCode.NoContent, (await s.Supervisor.DeleteAsync($"/api/maintenance/bus/{m.Id()}")).StatusCode);
                Assert.False(await db.BusReports.AnyAsync(x => x.Id == m.Id()));

                // Report + history rows.
                var rep = (await s.Employee1.PostOk("/api/reports", new { type = "EmployeeRequest", title = "Seat request", description = "Window seat please" }, HttpStatusCode.Created)).GetProperty("report").Id();
                await s.Supervisor.PostOk($"/api/reports/{rep}/comments", new { note = "Noted" });
                Assert.Equal(2, await db.ReportHistory.CountAsync(h => h.ReportId == rep));
                Assert.Equal(s.CompanyId, (await db.Reports.SingleAsync(r => r.Id == rep)).CompanyId);

                // Delete driver-less vehicle and employee.
                var extraBus = (await s.Admin.PostOk("/api/buses", new { plateNumber = $"DEL{s.BusId}{Guid.NewGuid():N}"[..12], capacity = 12, companyId = s.CompanyId }, HttpStatusCode.Created)).Id();
                Assert.True(await db.Buses.AnyAsync(b => b.Id == extraBus));
                Assert.Equal(HttpStatusCode.NoContent, (await s.Admin.DeleteAsync($"/api/buses/{extraBus}")).StatusCode);
                Assert.False(await db.Buses.AnyAsync(b => b.Id == extraBus));
                Assert.Equal(HttpStatusCode.NoContent, (await s.Supervisor.DeleteAsync($"/api/employees/{s.Employee2Id}")).StatusCode);
                Assert.False(await db.Employees.AnyAsync(e => e.Id == s.Employee2Id));
            }
        }

        // ───────────── Attachments / uploads ─────────────

        [Fact]
        public async Task Attachment_files_are_stored_outside_web_root_with_random_names_and_removed_on_delete()
        {
            var s = await Scenario.CreateAsync(f);
            var rep = (await s.BusDriver.PostOk("/api/reports", new { type = "Incident", title = "Mirror hit", description = "Side mirror damaged", busId = s.BusId }, HttpStatusCode.Created)).GetProperty("report").Id();

            byte[] pdf = [.. "%PDF-1.4\n%test\n"u8.ToArray()];
            var att = await (await Upload(s.BusDriver, rep, pdf, "../../evil name.pdf", "application/pdf")).Json();
            string stored;
            using (var db = Db(out var scope))
            using (scope)
            {
                var row = await db.Attachments.SingleAsync(a => a.Id == att.Id());
                stored = row.StoredFileName;
                Assert.Equal("evil name.pdf", row.OriginalFileName);   // path segments stripped
                Assert.Matches("^[0-9a-f]{32}\\.pdf$", stored);          // random server-side name
            }
            var path = Path.Combine(f.UploadsDirectory, stored);
            Assert.True(File.Exists(path));
            Assert.Equal(pdf, await File.ReadAllBytesAsync(path));
            Assert.False(Path.GetFullPath(path).Contains("wwwroot", StringComparison.OrdinalIgnoreCase));

            // RIFF/WAV renamed to .webp is refused; a real WebP header is accepted.
            byte[] wav = [.. "RIFF"u8.ToArray(), 0, 0, 0, 0, .. "WAVEfmt "u8.ToArray()];
            Assert.Equal(HttpStatusCode.BadRequest, (await Upload(s.BusDriver, rep, wav, "x.webp", "image/webp")).StatusCode);
            byte[] webp = [.. "RIFF"u8.ToArray(), 0, 0, 0, 0, .. "WEBPVP8 "u8.ToArray()];
            await (await Upload(s.BusDriver, rep, webp, "ok.webp", "image/webp")).EnsureOk();
            // Oversized file refused.
            var big = new byte[10 * 1024 * 1024 + 1];
            "%PDF"u8.CopyTo(big);
            Assert.Equal(HttpStatusCode.BadRequest, (await Upload(s.BusDriver, rep, big, "big.pdf", "application/pdf")).StatusCode);

            Assert.Equal(HttpStatusCode.NoContent, (await s.BusDriver.DeleteAsync($"/api/reports/{rep}/attachments/{att.Id()}")).StatusCode);
            Assert.False(File.Exists(path));
        }

        private static Task<HttpResponseMessage> Upload(HttpClient c, int reportId, byte[] bytes, string name, string type)
        {
            var content = new MultipartFormDataContent();
            var file = new ByteArrayContent(bytes);
            file.Headers.ContentType = new MediaTypeHeaderValue(type);
            content.Add(file, "file", name);
            return c.PostAsync($"/api/reports/{reportId}/attachments", content);
        }

        // ───────────── Egypt business day in dashboards ─────────────

        [Fact]
        public async Task Dashboards_count_trips_by_local_egypt_day_not_utc_day()
        {
            var s = await Scenario.CreateAsync(f);
            var clock = f.Services.GetRequiredService<BusinessClock>();
            var (todayStart, _) = clock.Day();
            // 00:01 local today (= 22:01/21:01 UTC of the previous UTC day) and 23:59 local yesterday.
            var justAfterMidnight = todayStart.AddMinutes(1);
            var justBeforeMidnight = todayStart.AddMinutes(-31);
            await s.Supervisor.PostOk("/api/truck-trips", new { truckId = s.TruckId, truckDriverId = s.TruckDriverId, startTime = justAfterMidnight, endTime = justAfterMidnight.AddMinutes(20) }, HttpStatusCode.Created);
            await s.Supervisor.PostOk("/api/truck-trips", new { truckId = s.TruckId, truckDriverId = s.TruckDriverId, startTime = justBeforeMidnight, endTime = justBeforeMidnight.AddMinutes(20) }, HttpStatusCode.Created);

            var driver = await s.TruckDriver.GetOk("/api/dashboard/truck-driver");
            var today = driver.GetProperty("todayTrips").EnumerateArray().Select(t => t.GetProperty("startTime").GetDateTime().ToUniversalTime()).ToList();
            Assert.Single(today);
            Assert.Equal(justAfterMidnight, today[0], TimeSpan.FromSeconds(1));

            var mgr = await s.Supervisor.GetOk("/api/dashboard/manager");
            Assert.Equal(1, mgr.GetProperty("tripsToday").GetInt32());
            var days = mgr.GetProperty("last7Days").EnumerateArray().ToList();
            Assert.Equal(clock.LocalDate(DateTime.UtcNow).ToString("yyyy-MM-dd"), days[^1].GetProperty("date").GetString());
            Assert.Equal(1, days[^1].GetProperty("scheduled").GetInt32());
            Assert.Equal(1, days[^2].GetProperty("scheduled").GetInt32());

            using var db = Db(out var scope);
            using (scope)
            {
                var stored = await db.TruckTrips.AsNoTracking().Where(t => t.TruckId == s.TruckId).OrderBy(t => t.StartTime).Select(t => t.TripDate).ToListAsync();
                Assert.Equal(clock.LocalDate(justBeforeMidnight).ToDateTime(TimeOnly.MinValue), stored[0]);
                Assert.Equal(clock.LocalDate(justAfterMidnight).ToDateTime(TimeOnly.MinValue), stored[1]);
            }
        }
    }
}
