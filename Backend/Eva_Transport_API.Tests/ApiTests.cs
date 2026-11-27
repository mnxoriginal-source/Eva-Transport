using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Eva_Transport_API.Data;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Eva_Transport_API.Tests
{
    /// <summary>A company with fleet, people and accounts, created through the public API.</summary>
    public sealed class Scenario
    {
        public int CompanyId, BusId, TruckId, BusDriverId, TruckDriverId, Employee1Id, Employee2Id;
        public HttpClient Admin = null!, Supervisor = null!, BusDriver = null!, TruckDriver = null!, Employee1 = null!;
        public string SupervisorUserId = "", BusDriverUserId = "", TruckDriverUserId = "", Employee1UserId = "";

        public static async Task<Scenario> CreateAsync(ApiFactory f)
        {
            var s = new Scenario { Admin = await f.AdminAsync() };
            var tag = Guid.NewGuid().ToString("N")[..8];
            s.CompanyId = (await s.Admin.PostOk("/api/companies", new { name = "Company " + tag, address = "Cairo", phone = "0201234567" }, HttpStatusCode.Created)).Id();
            s.BusDriverId = (await s.Admin.PostOk("/api/bus-drivers", new { name = "Bus Driver " + tag, type = "D", licenseNumber = "BL-" + tag, phone = "01000000001", companyId = s.CompanyId }, HttpStatusCode.Created)).Id();
            s.TruckDriverId = (await s.Admin.PostOk("/api/truck-drivers", new { name = "Truck Driver " + tag, type = "C", licenseNumber = "TL-" + tag, phone = "01000000002", companyId = s.CompanyId }, HttpStatusCode.Created)).Id();
            s.BusId = (await s.Admin.PostOk("/api/buses", new { plateNumber = "BUS-" + tag, capacity = 30, companyId = s.CompanyId, driverIds = new[] { s.BusDriverId } }, HttpStatusCode.Created)).Id();
            s.TruckId = (await s.Admin.PostOk("/api/trucks", new { plateNumber = "TRK-" + tag, capacity = 5000, companyId = s.CompanyId, driverIds = new[] { s.TruckDriverId } }, HttpStatusCode.Created)).Id();
            s.Employee1Id = (await s.Admin.PostOk("/api/employees", new { name = "Ahmed " + tag, phone = "01100000001", pickupLocation = "Nasr City", pickupLatitude = 30.06, pickupLongitude = 31.33, companyId = s.CompanyId }, HttpStatusCode.Created)).Id();
            s.Employee2Id = (await s.Admin.PostOk("/api/employees", new { name = "Mona " + tag, phone = "01100000002", pickupLocation = "Heliopolis", pickupLatitude = 30.09, pickupLongitude = 31.32, companyId = s.CompanyId }, HttpStatusCode.Created)).Id();

            (s.Supervisor, s.SupervisorUserId) = await f.CreateUserAsync(s.Admin, "Supervisor", s.CompanyId);
            (s.BusDriver, s.BusDriverUserId) = await f.CreateUserAsync(s.Admin, "BusDriver", s.CompanyId, busDriverId: s.BusDriverId);
            (s.TruckDriver, s.TruckDriverUserId) = await f.CreateUserAsync(s.Admin, "TruckDriver", s.CompanyId, truckDriverId: s.TruckDriverId);
            (s.Employee1, s.Employee1UserId) = await f.CreateUserAsync(s.Admin, "Employee", s.CompanyId, employeeId: s.Employee1Id);
            return s;
        }

        public async Task<int> CreateBusTripAsync(DateTime start, params int[] employees)
            => (await Supervisor.PostOk("/api/bus-trips", new
            {
                busId = BusId, busDriverId = BusDriverId, startTime = start, endTime = start.AddHours(1), routeName = "Morning",
                startLocationName = "Depot", startLatitude = 30.05, startLongitude = 31.24,
                destinationName = "Factory", destinationLatitude = 30.0, destinationLongitude = 31.2,
                employeeIds = employees
            }, HttpStatusCode.Created)).Id();
    }

    [Collection("api")]
    public sealed class DatabaseAndAuthTests(ApiFactory f)
    {
        [Fact]
        public async Task Database_is_reachable_and_all_migrations_are_applied()
        {
            using var scope = f.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.True(await db.Database.CanConnectAsync());
            Assert.Empty(await db.Database.GetPendingMigrationsAsync());
            Assert.Contains("20261113192738_FirstMig", await db.Database.GetAppliedMigrationsAsync());
            var health = await f.Client().GetAsync("/health");
            await health.EnsureOk();
        }

        [Fact]
        public async Task Public_registration_does_not_exist_and_endpoints_require_authentication()
        {
            var anon = f.Client();
            // Anonymous callers get 401 for unknown routes (routes are not revealed); an authenticated caller sees it does not exist.
            Assert.Equal(HttpStatusCode.Unauthorized, (await anon.PostAsJsonAsync("/api/auth/register", new { email = "x@y.z", password = "Abcdef12" })).StatusCode);
            var admin = await f.AdminAsync();
            Assert.Equal(HttpStatusCode.NotFound, (await admin.PostAsJsonAsync("/api/auth/register", new { email = "x@y.z", password = "Abcdef12" })).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await admin.PostAsJsonAsync("/api/auth/signup", new { email = "x@y.z", password = "Abcdef12" })).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/companies")).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/users")).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await anon.PostAsJsonAsync("/api/users", new { })).StatusCode);
        }

        [Fact]
        public async Task Setup_endpoint_is_one_time_and_token_protected()
        {
            var anon = f.Client();
            var status = await anon.GetOk("/api/setup/status");
            Assert.False(status.GetProperty("requiresSetup").GetBoolean());
            var again = await anon.PostAsJsonAsync("/api/setup/admin", new { setupToken = ApiFactory.SetupToken, fullName = "Evil", email = "evil@eva.test", password = "Evil#Pass123" });
            Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
            var wrong = await anon.PostAsJsonAsync("/api/setup/admin", new { setupToken = "nope", fullName = "Evil", email = "evil2@eva.test", password = "Evil#Pass123" });
            Assert.Equal(HttpStatusCode.Forbidden, wrong.StatusCode);
        }

        [Fact]
        public async Task Login_succeeds_with_valid_and_fails_with_invalid_credentials()
        {
            var ok = await f.Client().PostAsJsonAsync("/api/auth/login", new { email = ApiFactory.AdminEmail, password = ApiFactory.AdminPassword });
            await ok.EnsureOk();
            var body = await ok.Json();
            Assert.Equal("Admin", body.GetProperty("user").GetProperty("role").GetString());
            Assert.Contains(ok.Headers.GetValues("Set-Cookie"), c => c.StartsWith("eva_refresh=") && c.Contains("httponly", StringComparison.OrdinalIgnoreCase));
            Assert.False(body.TryGetProperty("refreshToken", out _)); // refresh token never exposed to JS

            var bad = await f.Client().PostAsJsonAsync("/api/auth/login", new { email = ApiFactory.AdminEmail, password = "Wrong#Pass1" });
            Assert.Equal(HttpStatusCode.Unauthorized, bad.StatusCode);
            var unknown = await f.Client().PostAsJsonAsync("/api/auth/login", new { email = "nobody@eva.test", password = "Wrong#Pass1" });
            Assert.Equal(HttpStatusCode.Unauthorized, unknown.StatusCode);
        }

        [Fact]
        public async Task Refresh_rotates_token_and_reuse_revokes_session()
        {
            var c = f.Client();
            await (await c.PostAsJsonAsync("/api/auth/login", new { email = ApiFactory.AdminEmail, password = ApiFactory.AdminPassword })).EnsureOk();
            var first = await c.PostAsync("/api/auth/refresh", null);
            await first.EnsureOk();
            var firstCookie = first.Headers.GetValues("Set-Cookie").First(x => x.StartsWith("eva_refresh="));
            var oldToken = firstCookie.Split(';')[0]["eva_refresh=".Length..];
            var second = await c.PostAsync("/api/auth/refresh", null);
            await second.EnsureOk();

            // Replaying the rotated token is detected and kills the session family.
            var replay = await f.Client().PostAsJsonAsync("/api/auth/refresh", new { refreshToken = oldToken });
            Assert.Equal(HttpStatusCode.Unauthorized, replay.StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await c.PostAsync("/api/auth/refresh", null)).StatusCode);

            // Logout revokes.
            var c2 = f.Client();
            await (await c2.PostAsJsonAsync("/api/auth/login", new { email = ApiFactory.AdminEmail, password = ApiFactory.AdminPassword })).EnsureOk();
            Assert.Equal(HttpStatusCode.NoContent, (await c2.PostAsync("/api/auth/logout", null)).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await c2.PostAsync("/api/auth/refresh", null)).StatusCode);
        }

        [Fact]
        public async Task Invitation_workflow_sets_password_and_link_is_single_use()
        {
            var admin = await f.AdminAsync();
            var company = (await admin.PostOk("/api/companies", new { name = "Invite Co " + Guid.NewGuid().ToString("N")[..6], address = "Giza", phone = "0201111111" }, HttpStatusCode.Created)).Id();
            var email = $"invitee-{Guid.NewGuid():N}@eva.test";
            var created = await admin.PostOk("/api/users", new { fullName = "Invitee", email, role = "Supervisor", companyId = company }, HttpStatusCode.Created);
            Assert.True(created.GetProperty("invitationPending").GetBoolean());

            // No password exists yet → cannot log in.
            Assert.Equal(HttpStatusCode.Unauthorized, (await f.Client().PostAsJsonAsync("/api/auth/login", new { email, password = "Any#Pass123" })).StatusCode);

            var body = f.Emails.LastBodyFor(email);
            Assert.DoesNotContain("password:", body, StringComparison.OrdinalIgnoreCase); // never a plaintext password
            var token = f.InvitationToken(email);
            var info = await f.Client().PostOk("/api/auth/invitations/validate", new { token });
            Assert.Equal("Supervisor", info.GetProperty("role").GetString());

            var weak = await f.Client().PostAsJsonAsync("/api/auth/invitations/accept", new { token, password = "weakpass" });
            Assert.Equal(HttpStatusCode.BadRequest, weak.StatusCode);
            (await f.Client().PostAsJsonAsync("/api/auth/invitations/accept", new { token, password = "Strong#Pass1" })).EnsureSuccessStatusCode();
            var reuse = await f.Client().PostAsJsonAsync("/api/auth/invitations/accept", new { token, password = "Other#Pass12" });
            Assert.Equal(HttpStatusCode.BadRequest, reuse.StatusCode);

            var user = await f.LoginAsync(email, "Strong#Pass1");
            var me = await user.GetOk("/api/auth/me");
            Assert.Equal(company, me.GetProperty("companyId").GetInt32());
        }

        [Fact]
        public async Task Resend_invitation_revokes_previous_link()
        {
            var admin = await f.AdminAsync();
            var email = $"resend-{Guid.NewGuid():N}@eva.test";
            var u = await admin.PostOk("/api/users", new { fullName = "Resend", email, role = "Admin" }, HttpStatusCode.Created);
            var first = f.InvitationToken(email);
            await admin.PostOk($"/api/users/{u.GetProperty("id").GetString()}/resend-invitation", new { });
            var second = f.InvitationToken(email);
            Assert.NotEqual(first, second);
            Assert.Equal(HttpStatusCode.BadRequest, (await f.Client().PostAsJsonAsync("/api/auth/invitations/validate", new { token = first })).StatusCode);
            await f.Client().PostOk("/api/auth/invitations/validate", new { token = second });
        }

        [Fact]
        public async Task Forgot_and_reset_password_flow()
        {
            var admin = await f.AdminAsync();
            var company = (await admin.PostOk("/api/companies", new { name = "Reset Co " + Guid.NewGuid().ToString("N")[..6], address = "Giza", phone = "0201111111" }, HttpStatusCode.Created)).Id();
            var (_, userId) = await f.CreateUserAsync(admin, "Supervisor", company);
            var user = await admin.GetOk("/api/users/" + userId);
            var email = user.GetProperty("email").GetString()!;

            var res = await f.Client().PostAsJsonAsync("/api/auth/forgot-password", new { email });
            Assert.Equal(HttpStatusCode.Accepted, res.StatusCode);
            var unknown = await f.Client().PostAsJsonAsync("/api/auth/forgot-password", new { email = "ghost@eva.test" });
            Assert.Equal(HttpStatusCode.Accepted, unknown.StatusCode); // no enumeration

            var body = f.Emails.LastBodyFor(email);
            var m = System.Text.RegularExpressions.Regex.Match(body, "reset-password\\?uid=([^&\"]+)&amp;token=([^\"&<\\s]+)");
            Assert.True(m.Success, "reset link missing");
            var uid = Uri.UnescapeDataString(m.Groups[1].Value);
            var token = Uri.UnescapeDataString(m.Groups[2].Value);
            Assert.Equal(HttpStatusCode.BadRequest, (await f.Client().PostAsJsonAsync("/api/auth/reset-password", new { userId = uid, token = "bogus", newPassword = "New#Pass1234" })).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await f.Client().PostAsJsonAsync("/api/auth/reset-password", new { userId = uid, token, newPassword = "New#Pass1234" })).StatusCode);
            await f.LoginAsync(email, "New#Pass1234");
            Assert.Equal(HttpStatusCode.Unauthorized, (await f.Client().PostAsJsonAsync("/api/auth/login", new { email, password = "User#Pass123" })).StatusCode);
        }

        [Fact]
        public async Task Change_password_and_deactivation_invalidate_existing_tokens()
        {
            var admin = await f.AdminAsync();
            var company = (await admin.PostOk("/api/companies", new { name = "Deact Co " + Guid.NewGuid().ToString("N")[..6], address = "Giza", phone = "0201111111" }, HttpStatusCode.Created)).Id();
            var (client, userId) = await f.CreateUserAsync(admin, "Supervisor", company);
            var oldAuth = client.DefaultRequestHeaders.Authorization;

            var changed = await client.PostOk("/api/auth/change-password", new { currentPassword = "User#Pass123", newPassword = "Changed#Pass1" });
            var stale = f.Client();
            stale.DefaultRequestHeaders.Authorization = oldAuth;
            await Task.Delay(100);
            Assert.Equal(HttpStatusCode.Unauthorized, (await stale.GetAsync("/api/auth/me")).StatusCode);
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", changed.GetProperty("accessToken").GetString());
            await client.GetOk("/api/auth/me");

            await admin.PostOk($"/api/users/{userId}/deactivate", new { });
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
            var email = (await admin.GetOk("/api/users/" + userId)).GetProperty("email").GetString();
            Assert.Equal(HttpStatusCode.Unauthorized, (await f.Client().PostAsJsonAsync("/api/auth/login", new { email, password = "Changed#Pass1" })).StatusCode);
            await admin.PostOk($"/api/users/{userId}/activate", new { });
            await f.LoginAsync(email!, "Changed#Pass1");
        }
    }

    [Collection("api")]
    public sealed class PermissionAndIsolationTests(ApiFactory f)
    {
        [Fact]
        public async Task Roles_are_enforced_on_the_server()
        {
            var s = await Scenario.CreateAsync(f);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Employee1.PostAsJsonAsync("/api/buses", new { plateNumber = "HACK-1", capacity = 10 })).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.BusDriver.GetAsync("/api/users")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Supervisor.PostAsJsonAsync("/api/companies", new { name = "X", address = "Y", phone = "0101010101" })).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Supervisor.PostAsJsonAsync("/api/users", new { fullName = "X", email = "x@x.io", role = "Admin" })).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.TruckDriver.GetAsync("/api/bus-trips")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Employee1.GetAsync("/api/dashboard/manager")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Employee1.PostAsJsonAsync("/api/locations", new { vehicleType = "Bus", vehicleId = s.BusId, latitude = 30, longitude = 31 })).StatusCode);

            // Employees only see themselves.
            var emps = await s.Employee1.GetOk("/api/employees");
            Assert.Equal(1, emps.GetProperty("totalCount").GetInt32());
            Assert.Equal(HttpStatusCode.NotFound, (await s.Employee1.GetAsync("/api/employees/" + s.Employee2Id)).StatusCode);

            // A forged role claim cannot be created client-side: tampering breaks the signature.
            var token = s.Employee1.DefaultRequestHeaders.Authorization!.Parameter!;
            var parts = token.Split('.');
            var forged = f.Client();
            forged.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", parts[0] + "." + parts[1].Replace("E", "A") + "." + parts[2]);
            Assert.Equal(HttpStatusCode.Unauthorized, (await forged.GetAsync("/api/auth/me")).StatusCode);
        }

        [Fact]
        public async Task Company_isolation_prevents_cross_company_access()
        {
            var a = await Scenario.CreateAsync(f);
            var b = await Scenario.CreateAsync(f);

            Assert.Equal(HttpStatusCode.NotFound, (await a.Supervisor.GetAsync("/api/employees/" + b.Employee1Id)).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await a.Supervisor.GetAsync("/api/buses/" + b.BusId)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await a.Supervisor.GetAsync("/api/companies/" + b.CompanyId)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await a.Supervisor.PutAsJsonAsync("/api/employees/" + b.Employee1Id, new { name = "Hijack", phone = "0101010101", pickupLocation = "Xyz" })).StatusCode);

            // Writing with another company's id is rejected, not silently accepted.
            var cross = await a.Supervisor.PostAsJsonAsync("/api/employees", new { name = "Spy", phone = "0101010101", pickupLocation = "Xyz", companyId = b.CompanyId });
            Assert.Equal(HttpStatusCode.Forbidden, cross.StatusCode);

            // Trip with another company's bus, or employees from another company.
            var start = DateTime.UtcNow.AddDays(3);
            var t1 = await a.Supervisor.PostAsJsonAsync("/api/bus-trips", new { busId = b.BusId, startTime = start, endTime = start.AddHours(1), employeeIds = Array.Empty<int>() });
            Assert.Equal(HttpStatusCode.Forbidden, t1.StatusCode);
            var t2 = await a.Supervisor.PostAsJsonAsync("/api/bus-trips", new { busId = a.BusId, startTime = start, endTime = start.AddHours(1), employeeIds = new[] { b.Employee1Id } });
            Assert.Equal(HttpStatusCode.BadRequest, t2.StatusCode);

            // Admin cannot link drivers of company B to a bus of company A.
            var mix = await a.Admin.PutAsJsonAsync("/api/buses/" + a.BusId, new { plateNumber = "MIX-" + a.BusId, capacity = 20, driverIds = new[] { b.BusDriverId } });
            Assert.Equal(HttpStatusCode.BadRequest, mix.StatusCode);

            // Listing returns only own company.
            var list = await a.Supervisor.GetOk("/api/employees?pageSize=100");
            Assert.All(list.GetProperty("items").EnumerateArray(), e => Assert.Equal(a.CompanyId, e.GetProperty("companyId").GetInt32()));

            // Messaging across companies is not allowed.
            var conv = await a.Supervisor.PostAsJsonAsync("/api/conversations", new { participantUserIds = new[] { b.SupervisorUserId } });
            Assert.Equal(HttpStatusCode.Forbidden, conv.StatusCode);

            // Reports of B are invisible to A.
            var rep = (await b.Employee1.PostOk("/api/reports", new { type = "EmployeeRequest", title = "Need seat", description = "Please add me" }, HttpStatusCode.Created)).GetProperty("report").Id();
            Assert.Equal(HttpStatusCode.NotFound, (await a.Supervisor.GetAsync("/api/reports/" + rep)).StatusCode);
        }
    }

    [Collection("api")]
    public sealed class CrudTests(ApiFactory f)
    {
        [Fact]
        public async Task Company_crud_with_search_sort_and_pagination()
        {
            var admin = await f.AdminAsync();
            var tag = Guid.NewGuid().ToString("N")[..6];
            for (var i = 0; i < 3; i++)
                await admin.PostOk("/api/companies", new { name = $"Paging {tag} {i}", address = "Alex", phone = "0301234567" }, HttpStatusCode.Created);
            var page = await admin.GetOk($"/api/companies?search=Paging%20{tag}&pageSize=2&page=1&sortBy=name&sortDir=desc");
            Assert.Equal(3, page.GetProperty("totalCount").GetInt32());
            Assert.Equal(2, page.GetProperty("totalPages").GetInt32());
            var items = page.GetProperty("items").EnumerateArray().ToList();
            Assert.Equal($"Paging {tag} 2", items[0].GetProperty("name").GetString());

            var id = items[0].Id();
            var dup = await admin.PostAsJsonAsync("/api/companies", new { name = $"Paging {tag} 1", address = "Alex", phone = "0301234567" });
            Assert.Equal(HttpStatusCode.Conflict, dup.StatusCode);
            var updated = await (await admin.PutAsJsonAsync("/api/companies/" + id, new { name = $"Renamed {tag}", address = "Alex 2", phone = "0301234567", isActive = false })).Json();
            Assert.Equal($"Renamed {tag}", updated.GetProperty("name").GetString());
            Assert.False(updated.GetProperty("isActive").GetBoolean());
            Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync("/api/companies/" + id)).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync("/api/companies/" + id)).StatusCode);

            var invalid = await admin.PostAsJsonAsync("/api/companies", new { name = "", address = "", phone = "abc" });
            Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        }

        [Fact]
        public async Task Vehicles_drivers_and_employees_crud()
        {
            var s = await Scenario.CreateAsync(f);
            var bus = await s.Admin.GetOk("/api/buses/" + s.BusId);
            Assert.Equal(s.BusDriverId, bus.GetProperty("drivers")[0].Id());
            Assert.Equal(HttpStatusCode.BadRequest, (await s.Admin.PostAsJsonAsync("/api/buses", new { plateNumber = "CAP-" + s.BusId, capacity = 2147483647, companyId = s.CompanyId })).StatusCode);
            Assert.Equal(HttpStatusCode.Conflict, (await s.Admin.PostAsJsonAsync("/api/buses", new { plateNumber = bus.GetProperty("plateNumber").GetString(), capacity = 10, companyId = s.CompanyId })).StatusCode);

            // Bus driver sees only their bus.
            var mine = await s.BusDriver.GetOk("/api/buses");
            Assert.Equal(1, mine.GetProperty("totalCount").GetInt32());

            // Supervisor manages employees of own company.
            var e = await s.Supervisor.PostOk("/api/employees", new { name = "New Hire", phone = "01200000000", pickupLocation = "Maadi", department = "QA" }, HttpStatusCode.Created);
            Assert.Equal(s.CompanyId, e.GetProperty("companyId").GetInt32());
            var upd = await (await s.Supervisor.PutAsJsonAsync("/api/employees/" + e.Id(), new { name = "New Hire 2", phone = "01200000000", pickupLocation = "Maadi", pickupLatitude = 29.96, pickupLongitude = 31.25 })).Json();
            Assert.Equal(29.96, upd.GetProperty("pickupLatitude").GetDouble());
            var search = await s.Supervisor.GetOk("/api/employees?search=New%20Hire");
            Assert.Equal(1, search.GetProperty("totalCount").GetInt32());
            Assert.Equal(HttpStatusCode.NoContent, (await s.Supervisor.DeleteAsync("/api/employees/" + e.Id())).StatusCode);

            // Linked records cannot be deleted while an account uses them.
            Assert.Equal(HttpStatusCode.Conflict, (await s.Admin.DeleteAsync("/api/employees/" + s.Employee1Id)).StatusCode);
            Assert.Equal(HttpStatusCode.Conflict, (await s.Admin.DeleteAsync("/api/bus-drivers/" + s.BusDriverId)).StatusCode);

            // Truck update + delete.
            var t = await (await s.Admin.PutAsJsonAsync("/api/trucks/" + s.TruckId, new { plateNumber = "UPD-" + s.TruckId, capacity = 7000, model = "Volvo", driverIds = new[] { s.TruckDriverId } })).Json();
            Assert.Equal("Volvo", t.GetProperty("model").GetString());
            var extraTruck = (await s.Admin.PostOk("/api/trucks", new { plateNumber = "DEL-" + s.TruckId, capacity = 100, companyId = s.CompanyId }, HttpStatusCode.Created)).Id();
            Assert.Equal(HttpStatusCode.NoContent, (await s.Admin.DeleteAsync("/api/trucks/" + extraTruck)).StatusCode);
        }

        [Fact]
        public async Task Account_linking_rules_are_validated()
        {
            var a = await Scenario.CreateAsync(f);
            var b = await Scenario.CreateAsync(f);
            // Bus driver record from another company.
            var res = await a.Admin.PostAsJsonAsync("/api/users", new { fullName = "Bad Link", email = $"bad-{Guid.NewGuid():N}@eva.test", role = "BusDriver", companyId = a.CompanyId, busDriverId = b.BusDriverId });
            Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
            // Already linked record.
            var dup = await a.Admin.PostAsJsonAsync("/api/users", new { fullName = "Dup Link", email = $"dup-{Guid.NewGuid():N}@eva.test", role = "Employee", companyId = a.CompanyId, employeeId = a.Employee1Id });
            Assert.Equal(HttpStatusCode.Conflict, dup.StatusCode);
            // Missing link for driver role.
            var missing = await a.Admin.PostAsJsonAsync("/api/users", new { fullName = "No Link", email = $"nolink-{Guid.NewGuid():N}@eva.test", role = "TruckDriver", companyId = a.CompanyId });
            Assert.Equal(HttpStatusCode.BadRequest, missing.StatusCode);
            // Duplicate email.
            var email = (await a.Admin.GetOk("/api/users/" + a.SupervisorUserId)).GetProperty("email").GetString();
            Assert.Equal(HttpStatusCode.Conflict, (await a.Admin.PostAsJsonAsync("/api/users", new { fullName = "Dup", email, role = "Supervisor", companyId = a.CompanyId })).StatusCode);
            var users = await a.Admin.GetOk($"/api/users?companyId={a.CompanyId}&role=Supervisor");
            Assert.Equal(1, users.GetProperty("totalCount").GetInt32());
        }
    }

    [Collection("api")]
    public sealed class OperationsTests(ApiFactory f)
    {
        [Fact]
        public async Task Bus_trip_lifecycle_with_assignments_pickups_and_notifications()
        {
            var s = await Scenario.CreateAsync(f);
            var start = DateTime.UtcNow.AddMinutes(30);
            var tripId = await s.CreateBusTripAsync(start, s.Employee1Id, s.Employee2Id);

            // Overlapping trip for the same bus is rejected.
            var overlap = await s.Supervisor.PostAsJsonAsync("/api/bus-trips", new { busId = s.BusId, startTime = start.AddMinutes(30), endTime = start.AddHours(2), employeeIds = Array.Empty<int>() });
            Assert.Equal(HttpStatusCode.Conflict, overlap.StatusCode);
            var badTimes = await s.Supervisor.PostAsJsonAsync("/api/bus-trips", new { busId = s.BusId, startTime = start.AddDays(2), endTime = start.AddDays(2).AddHours(-1), employeeIds = Array.Empty<int>() });
            Assert.Equal(HttpStatusCode.BadRequest, badTimes.StatusCode);

            // Driver and employee received assignment notifications (persisted).
            var driverNotifs = await s.BusDriver.GetOk("/api/notifications");
            Assert.Contains(driverNotifs.GetProperty("items").EnumerateArray(), n => n.GetProperty("type").GetString() == "Assignment");
            var unread = await s.Employee1.GetOk("/api/notifications/unread-count");
            Assert.True(unread.GetProperty("count").GetInt32() >= 1);

            // Employee sees the trip; driver dashboard shows it with employees.
            var empTrips = await s.Employee1.GetOk("/api/bus-trips");
            Assert.Equal(tripId, empTrips.GetProperty("items")[0].Id());
            var dash = await s.BusDriver.GetOk("/api/dashboard/bus-driver");
            Assert.Equal(tripId, dash.GetProperty("currentTrip").Id());
            Assert.Equal(2, dash.GetProperty("currentTrip").GetProperty("employees").GetArrayLength());

            // Status workflow: driver cannot cancel or jump to Completed from Scheduled.
            Assert.Equal(HttpStatusCode.Forbidden, (await s.BusDriver.PatchAsJsonAsync($"/api/bus-trips/{tripId}/status", new { status = "Cancelled" }, HttpExtensions.JsonOpts)).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest, (await s.BusDriver.PatchAsJsonAsync($"/api/bus-trips/{tripId}/status", new { status = "Completed" }, HttpExtensions.JsonOpts)).StatusCode);
            var started = await (await s.BusDriver.PatchAsJsonAsync($"/api/bus-trips/{tripId}/status", new { status = "InProgress" }, HttpExtensions.JsonOpts)).Json();
            Assert.Equal("InProgress", started.GetProperty("status").GetString());
            Assert.NotEqual(JsonValueKind.Null, started.GetProperty("actualStartTime").ValueKind);

            var picked = await (await s.BusDriver.PatchAsJsonAsync($"/api/bus-trips/{tripId}/employees/{s.Employee1Id}/pickup", new { status = "PickedUp" }, HttpExtensions.JsonOpts)).Json();
            Assert.Equal("PickedUp", picked.GetProperty("employees").EnumerateArray().First(e => e.GetProperty("employeeId").GetInt32() == s.Employee1Id).GetProperty("pickupStatus").GetString());

            var delayed = await (await s.BusDriver.PatchAsJsonAsync($"/api/bus-trips/{tripId}/status", new { status = "Delayed", note = "Traffic" }, HttpExtensions.JsonOpts)).Json();
            Assert.Equal("Traffic", delayed.GetProperty("statusNote").GetString());
            var done = await (await s.BusDriver.PatchAsJsonAsync($"/api/bus-trips/{tripId}/status", new { status = "Completed" }, HttpExtensions.JsonOpts)).Json();
            Assert.Equal("Completed", done.GetProperty("status").GetString());

            // Completed trips are immutable; manager dashboard counts it.
            Assert.Equal(HttpStatusCode.BadRequest, (await s.Supervisor.PutAsJsonAsync("/api/bus-trips/" + tripId, new { busId = s.BusId, startTime = start, endTime = start.AddHours(1), employeeIds = Array.Empty<int>() })).StatusCode);
            var mgr = await s.Supervisor.GetOk("/api/dashboard/manager");
            Assert.Equal(100.0, mgr.GetProperty("onTimeRatePercent").GetDouble());
            Assert.Equal(2, mgr.GetProperty("totalEmployees").GetInt32());

            // Manager notifications from driver updates; mark-all-read works.
            var supCount = (await s.Supervisor.GetOk("/api/notifications/unread-count")).GetProperty("count").GetInt32();
            Assert.True(supCount >= 3);
            await s.Supervisor.PostOk("/api/notifications/read-all", new { });
            Assert.Equal(0, (await s.Supervisor.GetOk("/api/notifications/unread-count")).GetProperty("count").GetInt32());
        }

        [Fact]
        public async Task Truck_trip_lifecycle()
        {
            var s = await Scenario.CreateAsync(f);
            var start = DateTime.UtcNow.AddMinutes(10);
            var trip = await s.Supervisor.PostOk("/api/truck-trips", new
            {
                truckId = s.TruckId, truckDriverId = s.TruckDriverId, startTime = start, endTime = start.AddHours(3), cargoDescription = "Pallets",
                originName = "Warehouse A", originLatitude = 30.0, originLongitude = 31.0, destinationName = "Factory B", destinationLatitude = 30.5, destinationLongitude = 31.5
            }, HttpStatusCode.Created);
            Assert.Equal("DEL-" + trip.Id(), trip.GetProperty("reference").GetString());
            var dash = await s.TruckDriver.GetOk("/api/dashboard/truck-driver");
            Assert.Equal(1, dash.GetProperty("todayTrips").GetArrayLength());
            Assert.True(dash.GetProperty("plannedDistanceKmToday").GetDouble() > 50);
            await (await s.TruckDriver.PatchAsJsonAsync($"/api/truck-trips/{trip.Id()}/status", new { status = "InProgress" }, HttpExtensions.JsonOpts)).EnsureOk();
            await (await s.TruckDriver.PatchAsJsonAsync($"/api/truck-trips/{trip.Id()}/status", new { status = "Completed" }, HttpExtensions.JsonOpts)).EnsureOk();
            var after = await s.TruckDriver.GetOk("/api/dashboard/truck-driver");
            Assert.Equal(1, after.GetProperty("completedToday").GetInt32());
            Assert.Equal(HttpStatusCode.NoContent, (await s.Supervisor.DeleteAsync("/api/truck-trips/" + trip.Id())).StatusCode);
        }

        [Fact]
        public async Task Report_workflow_history_maintenance_sync_and_stats()
        {
            var s = await Scenario.CreateAsync(f);
            var created = await s.BusDriver.PostOk("/api/reports", new { type = "BusMaintenance", title = "Brake noise", description = "Front brakes squeal", priority = "High", busId = s.BusId }, HttpStatusCode.Created);
            var id = created.GetProperty("report").Id();
            Assert.Equal(s.CompanyId, created.GetProperty("report").GetProperty("companyId").GetInt32());

            // A maintenance work order was opened automatically.
            var maint = await s.Supervisor.GetOk("/api/maintenance/bus?vehicleId=" + s.BusId);
            var wo = maint.GetProperty("items").EnumerateArray().Single(m => m.TryGetProperty("reportId", out var r) && r.ValueKind == JsonValueKind.Number && r.GetInt32() == id);
            Assert.Equal("Pending", wo.GetProperty("status").GetString());

            // Driver cannot assign; supervisor can.
            Assert.Equal(HttpStatusCode.Forbidden, (await s.BusDriver.PostAsJsonAsync($"/api/reports/{id}/assign", new { assignedToUserId = s.SupervisorUserId })).StatusCode);
            var assigned = await s.Supervisor.PostOk($"/api/reports/{id}/assign", new { assignedToUserId = s.SupervisorUserId, note = "I'll handle it" });
            Assert.Equal("Assigned", assigned.GetProperty("report").GetProperty("status").GetString());

            // Resolve requires resolution details.
            Assert.Equal(HttpStatusCode.BadRequest, (await s.Supervisor.PostAsJsonAsync($"/api/reports/{id}/status", new { status = "Resolved" }, HttpExtensions.JsonOpts)).StatusCode);
            await s.Supervisor.PostOk($"/api/reports/{id}/status", new { status = "InProgress" });
            await s.Supervisor.PostOk($"/api/reports/{id}/comments", new { note = "Parts ordered" });
            var resolved = await s.Supervisor.PostOk($"/api/reports/{id}/status", new { status = "Resolved", resolutionDetails = "Pads replaced" });
            Assert.Equal("Pads replaced", resolved.GetProperty("report").GetProperty("resolutionDetails").GetString());
            var closed = await s.Supervisor.PostOk($"/api/reports/{id}/status", new { status = "Closed" });
            var actions = closed.GetProperty("history").EnumerateArray().Select(h => h.GetProperty("action").GetString()).ToList();
            Assert.Equal(new[] { "Created", "Assigned", "StatusChanged", "Comment", "StatusChanged", "StatusChanged" }, actions);
            Assert.Equal(HttpStatusCode.BadRequest, (await s.Supervisor.PostAsJsonAsync($"/api/reports/{id}/status", new { status = "Open" }, HttpExtensions.JsonOpts)).StatusCode);

            var wo2 = await s.Supervisor.GetOk("/api/maintenance/bus/" + wo.Id());
            Assert.Equal("Completed", wo2.GetProperty("status").GetString());

            // Creator was notified of updates.
            var notes = await s.BusDriver.GetOk("/api/notifications?pageSize=50");
            Assert.Contains(notes.GetProperty("items").EnumerateArray(), n => n.GetProperty("type").GetString() == "ReportUpdate");

            // Employees cannot file maintenance reports; their requests are visible only to them + managers.
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Employee1.PostAsJsonAsync("/api/reports", new { type = "BusMaintenance", title = "x x x", description = "y y y y", busId = s.BusId }, HttpExtensions.JsonOpts)).StatusCode);
            await s.Employee1.PostOk("/api/reports", new { type = "EmployeeRequest", title = "Change stop", description = "Move my pickup point" }, HttpStatusCode.Created);
            Assert.Equal(1, (await s.Employee1.GetOk("/api/reports")).GetProperty("totalCount").GetInt32());
            Assert.Equal(1, (await s.BusDriver.GetOk("/api/reports")).GetProperty("totalCount").GetInt32());

            var stats = await s.Supervisor.GetOk("/api/reports/stats");
            Assert.Equal(2, stats.GetProperty("total").GetInt32());
            Assert.Equal(1, stats.GetProperty("closed").GetInt32());
            Assert.Equal(1, stats.GetProperty("byType").GetProperty("EmployeeRequest").GetInt32());

            var filtered = await s.Supervisor.GetOk("/api/reports?status=Closed&type=BusMaintenance");
            Assert.Equal(1, filtered.GetProperty("totalCount").GetInt32());
        }

        [Fact]
        public async Task File_uploads_are_validated_stored_and_downloadable()
        {
            var s = await Scenario.CreateAsync(f);
            var id = (await s.BusDriver.PostOk("/api/reports", new { type = "VehicleBreakdown", title = "Flat tyre", description = "Rear left tyre", busId = s.BusId }, HttpStatusCode.Created)).GetProperty("report").Id();

            byte[] png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3, 4, 5];
            var ok = await Upload(s.BusDriver, id, png, "photo.png", "image/png");
            await ok.EnsureOk();
            var att = await ok.Json();

            var exe = await Upload(s.BusDriver, id, [0x4D, 0x5A, 0x90, 0x00, 1, 2, 3, 4], "virus.png", "image/png");
            Assert.Equal(HttpStatusCode.BadRequest, exe.StatusCode);
            var script = await Upload(s.BusDriver, id, "alert(1)"u8.ToArray(), "x.js", "text/javascript");
            Assert.Equal(HttpStatusCode.BadRequest, script.StatusCode);

            var dl = await s.Supervisor.GetAsync($"/api/reports/{id}/attachments/{att.Id()}");
            await dl.EnsureOk();
            Assert.Equal(png, await dl.Content.ReadAsByteArrayAsync());
            Assert.Equal("image/png", dl.Content.Headers.ContentType!.MediaType);

            // Not visible to an unrelated employee.
            Assert.Equal(HttpStatusCode.NotFound, (await s.Employee1.GetAsync($"/api/reports/{id}/attachments/{att.Id()}")).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await s.BusDriver.DeleteAsync($"/api/reports/{id}/attachments/{att.Id()}")).StatusCode);
        }

        private static Task<HttpResponseMessage> Upload(HttpClient c, int reportId, byte[] bytes, string name, string type)
        {
            var content = new MultipartFormDataContent();
            var file = new ByteArrayContent(bytes);
            file.Headers.ContentType = new MediaTypeHeaderValue(type);
            content.Add(file, "file", name);
            return c.PostAsync($"/api/reports/{reportId}/attachments", content);
        }

        [Fact]
        public async Task Gps_locations_are_authorised_stored_and_shown_on_map()
        {
            var s = await Scenario.CreateAsync(f);
            var other = await Scenario.CreateAsync(f);
            var tripId = await s.CreateBusTripAsync(DateTime.UtcNow.AddMinutes(5), s.Employee1Id);

            // Before any GPS fix the vehicle is reported as having no location (nothing invented).
            var before = await s.Supervisor.GetOk("/api/locations/map");
            var busBefore = before.GetProperty("vehicles").EnumerateArray().Single(v => v.GetProperty("vehicleId").GetInt32() == s.BusId && v.GetProperty("vehicleType").GetString() == "Bus");
            Assert.False(busBefore.GetProperty("hasLocation").GetBoolean());

            await (await s.BusDriver.PatchAsJsonAsync($"/api/bus-trips/{tripId}/status", new { status = "InProgress" }, HttpExtensions.JsonOpts)).EnsureOk();
            var fix = await s.BusDriver.PostOk("/api/locations", new { vehicleType = "Bus", vehicleId = s.BusId, latitude = 30.0444, longitude = 31.2357, speedKmh = 40, accuracyMeters = 8 });
            Assert.Equal(tripId, fix.GetProperty("tripId").GetInt32());

            // Unassigned driver / other company's driver cannot report this bus.
            Assert.Equal(HttpStatusCode.Forbidden, (await other.BusDriver.PostAsJsonAsync("/api/locations", new { vehicleType = "Bus", vehicleId = s.BusId, latitude = 1, longitude = 1 }, HttpExtensions.JsonOpts)).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest, (await s.BusDriver.PostAsJsonAsync("/api/locations", new { vehicleType = "Bus", vehicleId = s.BusId, latitude = 95, longitude = 1 }, HttpExtensions.JsonOpts)).StatusCode);

            var map = await s.Supervisor.GetOk("/api/locations/map");
            var bus = map.GetProperty("vehicles").EnumerateArray().Single(v => v.GetProperty("vehicleId").GetInt32() == s.BusId && v.GetProperty("vehicleType").GetString() == "Bus");
            Assert.True(bus.GetProperty("hasLocation").GetBoolean());
            Assert.Equal(30.0444, bus.GetProperty("latitude").GetDouble());
            var route = map.GetProperty("routes").EnumerateArray().Single(r => r.GetProperty("tripId").GetInt32() == tripId);
            Assert.Equal(3, route.GetProperty("plannedPath").GetArrayLength()); // depot → pickup → destination
            Assert.Equal(1, route.GetProperty("actualPath").GetArrayLength());

            // The employee on the trip sees the bus; the other company's supervisor does not.
            var empMap = await s.Employee1.GetOk("/api/locations/map");
            Assert.Single(empMap.GetProperty("vehicles").EnumerateArray());
            var otherMap = await other.Supervisor.GetOk("/api/locations/map");
            Assert.DoesNotContain(otherMap.GetProperty("vehicles").EnumerateArray(), v => v.GetProperty("vehicleId").GetInt32() == s.BusId && v.GetProperty("vehicleType").GetString() == "Bus");

            var history = await s.Supervisor.GetOk($"/api/locations/bus/{s.BusId}/history");
            Assert.Equal(1, history.GetArrayLength());
            Assert.Equal(HttpStatusCode.Forbidden, (await other.Supervisor.GetAsync($"/api/locations/bus/{s.BusId}/history")).StatusCode);
        }
    }

    [Collection("api")]
    public sealed class RealtimeAndDeletionTests(ApiFactory f)
    {
        private HubConnection Hub(HttpClient authed) => new HubConnectionBuilder()
            .WithUrl(new Uri(f.Server.BaseAddress, "hubs/eva"), o =>
            {
                o.HttpMessageHandlerFactory = _ => f.Server.CreateHandler();
                o.AccessTokenProvider = () => Task.FromResult<string?>(authed.DefaultRequestHeaders.Authorization!.Parameter);
                o.Transports = Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;
            })
            .AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter()))
            .Build();

        [Fact]
        public async Task SignalR_messaging_is_persistent_real_time_and_tracks_unread()
        {
            var s = await Scenario.CreateAsync(f);
            var conv = await s.Employee1.PostOk("/api/conversations", new { participantUserIds = new[] { s.BusDriverUserId } });
            var convId = conv.Id();
            // Creating the same 1:1 again returns the existing conversation.
            Assert.Equal(convId, (await s.Employee1.PostOk("/api/conversations", new { participantUserIds = new[] { s.BusDriverUserId } })).Id());

            await using var driverHub = Hub(s.BusDriver);
            await using var employeeHub = Hub(s.Employee1);
            var received = new TaskCompletionSource<JsonElement>(TaskCreationOptions.RunContinuationsAsynchronously);
            var notified = new TaskCompletionSource<JsonElement>(TaskCreationOptions.RunContinuationsAsynchronously);
            driverHub.On<JsonElement>("message", m => received.TrySetResult(m));
            driverHub.On<JsonElement>("notification", n => notified.TrySetResult(n));
            await driverHub.StartAsync();
            await employeeHub.StartAsync();

            var sent = await employeeHub.InvokeAsync<JsonElement>("SendMessage", convId, "I will be 5 minutes late");
            var msg = await received.Task.WaitAsync(TimeSpan.FromSeconds(10));
            Assert.Equal("I will be 5 minutes late", msg.GetProperty("content").GetString());
            Assert.Equal(sent.GetProperty("id").GetInt64(), msg.GetProperty("id").GetInt64());
            var n = await notified.Task.WaitAsync(TimeSpan.FromSeconds(10));
            Assert.Equal("Message", n.GetProperty("type").GetString());

            // Persisted + unread counters.
            var history = await s.BusDriver.GetOk($"/api/conversations/{convId}/messages");
            Assert.Equal(1, history.GetArrayLength());
            Assert.Equal(1, (await s.BusDriver.GetOk("/api/conversations/unread-count")).GetProperty("count").GetInt32());
            var list = await s.BusDriver.GetOk("/api/conversations");
            Assert.Equal(1, list[0].GetProperty("unreadCount").GetInt32());

            // REST send also works; mark read clears unread.
            await s.BusDriver.PostOk($"/api/conversations/{convId}/messages", new { content = "No problem" });
            Assert.Equal(HttpStatusCode.NoContent, (await s.BusDriver.PostAsync($"/api/conversations/{convId}/read", null)).StatusCode);
            Assert.Equal(0, (await s.BusDriver.GetOk("/api/conversations/unread-count")).GetProperty("count").GetInt32());
            Assert.Equal(1, (await s.Employee1.GetOk("/api/conversations/unread-count")).GetProperty("count").GetInt32());

            // Non-participants cannot read or send.
            Assert.Equal(HttpStatusCode.NotFound, (await s.TruckDriver.GetAsync($"/api/conversations/{convId}/messages")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await s.TruckDriver.PostAsJsonAsync($"/api/conversations/{convId}/messages", new { content = "hi" })).StatusCode);
            await Assert.ThrowsAnyAsync<Exception>(() => Hub(s.TruckDriver) is var h ? StartAndSend(h, convId) : Task.CompletedTask);

            // Unauthenticated hub connections are refused.
            var anon = new HubConnectionBuilder().WithUrl(new Uri(f.Server.BaseAddress, "hubs/eva"), o =>
            {
                o.HttpMessageHandlerFactory = _ => f.Server.CreateHandler();
                o.Transports = Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;
            }).Build();
            await Assert.ThrowsAnyAsync<Exception>(() => anon.StartAsync());
        }

        private static async Task StartAndSend(HubConnection h, int convId)
        {
            await using (h)
            {
                await h.StartAsync();
                await h.InvokeAsync<JsonElement>("SendMessage", convId, "intrusion");
            }
        }

        [Fact]
        public async Task Location_updates_are_pushed_to_supervisors_in_real_time()
        {
            var s = await Scenario.CreateAsync(f);
            await using var hub = Hub(s.Supervisor);
            var got = new TaskCompletionSource<JsonElement>(TaskCreationOptions.RunContinuationsAsynchronously);
            hub.On<JsonElement>("location", l => got.TrySetResult(l));
            await hub.StartAsync();
            await s.BusDriver.PostOk("/api/locations", new { vehicleType = "Bus", vehicleId = s.BusId, latitude = 30.1, longitude = 31.3 });
            var loc = await got.Task.WaitAsync(TimeSpan.FromSeconds(10));
            Assert.Equal(s.BusId, loc.GetProperty("vehicleId").GetInt32());
        }

        [Fact]
        public async Task Deleting_a_company_removes_all_its_data_and_nothing_else()
        {
            var keep = await Scenario.CreateAsync(f);
            var gone = await Scenario.CreateAsync(f);
            var tripId = await gone.CreateBusTripAsync(DateTime.UtcNow.AddMinutes(5), gone.Employee1Id, gone.Employee2Id);
            await (await gone.BusDriver.PatchAsJsonAsync($"/api/bus-trips/{tripId}/status", new { status = "InProgress" }, HttpExtensions.JsonOpts)).EnsureOk();
            await gone.BusDriver.PostOk("/api/locations", new { vehicleType = "Bus", vehicleId = gone.BusId, latitude = 30.1, longitude = 31.3 });
            var rep = (await gone.BusDriver.PostOk("/api/reports", new { type = "BusMaintenance", title = "Oil leak", description = "Oil under the bus", busId = gone.BusId }, HttpStatusCode.Created)).GetProperty("report").Id();
            await gone.Supervisor.PostOk($"/api/reports/{rep}/comments", new { note = "Seen" });
            var conv = (await gone.Employee1.PostOk("/api/conversations", new { participantUserIds = new[] { gone.BusDriverUserId }, message = "hello" })).Id();
            await gone.Supervisor.PostOk("/api/truck-trips", new { truckId = gone.TruckId, truckDriverId = gone.TruckDriverId, startTime = DateTime.UtcNow.AddDays(1), endTime = DateTime.UtcNow.AddDays(1).AddHours(2) }, HttpStatusCode.Created);

            var res = await gone.Admin.DeleteAsync("/api/companies/" + gone.CompanyId);
            await res.EnsureStatus(HttpStatusCode.NoContent);

            using var scope = f.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.False(await db.Companies.AnyAsync(c => c.Id == gone.CompanyId));
            Assert.False(await db.Buses.AnyAsync(b => b.CompanyId == gone.CompanyId));
            Assert.False(await db.Employees.AnyAsync(e => e.CompanyId == gone.CompanyId));
            Assert.False(await db.BusDrivers.AnyAsync(e => e.CompanyId == gone.CompanyId));
            Assert.False(await db.BusTrips.AnyAsync(t => t.Id == tripId));
            Assert.False(await db.BusTripEmployees.AnyAsync(t => t.BusTripId == tripId));
            Assert.False(await db.Reports.AnyAsync(r => r.Id == rep));
            Assert.False(await db.ReportHistory.AnyAsync(r => r.ReportId == rep));
            Assert.False(await db.Conversations.AnyAsync(c => c.Id == conv));
            Assert.False(await db.VehicleLocations.AnyAsync(l => l.BusId == gone.BusId));
            Assert.False(await db.Users.AnyAsync(u => u.CompanyId == gone.CompanyId));
            Assert.False(await db.BusReports.AnyAsync(m => m.BusId == gone.BusId));

            // The other company is untouched and its users still work.
            Assert.True(await db.Buses.AnyAsync(b => b.Id == keep.BusId));
            Assert.True(await db.Users.AnyAsync(u => u.Id == keep.SupervisorUserId));
            await keep.Supervisor.GetOk("/api/employees");
            // Deleted users' tokens stop working.
            Assert.Equal(HttpStatusCode.Unauthorized, (await gone.Supervisor.GetAsync("/api/auth/me")).StatusCode);
        }
    }
}
