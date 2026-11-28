using System.Net;
using System.Net.Http.Json;
using Eva_Transport_API.Data;
using Eva_Transport_API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Eva_Transport_API.Tests
{
    /// <summary>Accounts are created by the administrator with an email + password (Part 0.4).</summary>
    [Collection("api")]
    public sealed class AccountTests(ApiFactory f)
    {
        private static string NewMail(string who) => $"{who}-{Guid.NewGuid():N}@eva.test";

        private async Task<T> InDb<T>(Func<AppDbContext, Task<T>> q)
        {
            using var scope = f.Services.CreateScope();
            return await q(scope.ServiceProvider.GetRequiredService<AppDbContext>());
        }

        private async Task<HttpResponseMessage> Login(string email, string password)
            => await f.Client().PostAsJsonAsync("/api/auth/login", new { email, password });

        [Fact]
        public async Task Each_role_signs_in_right_away_and_only_non_admins_must_change_the_password()
        {
            var s = await Scenario.CreateAsync(f);

            // Admin: created with a password, can use it immediately, no forced change.
            var adminMail = NewMail("admin2");
            await s.Admin.PostOk("/api/users", new { role = "Admin", fullName = "Second Admin", email = adminMail, password = ApiFactory.UserPassword }, HttpStatusCode.Created);
            var adminLogin = await (await Login(adminMail, ApiFactory.UserPassword)).Json();
            Assert.False(adminLogin.GetProperty("user").GetProperty("mustChangePassword").GetBoolean());

            // Non-admins: forced change on first sign-in; until then only the allowed auth endpoints work.
            var mail = NewMail("emp");
            await s.Admin.PostOk("/api/employees", new { name = "First Login", phone = "01200000009", pickupLocation = "Dokki", companyId = s.CompanyId, email = mail, password = ApiFactory.TempPassword }, HttpStatusCode.Created);
            var first = await (await Login(mail, ApiFactory.TempPassword)).Json();
            Assert.True(first.GetProperty("user").GetProperty("mustChangePassword").GetBoolean());
            Assert.Equal("Employee", first.GetProperty("user").GetProperty("role").GetString());

            var c = await f.SignInFirstTimeAsync(mail);
            Assert.False((await c.GetOk("/api/auth/me")).GetProperty("mustChangePassword").GetBoolean());
            // The one-time change is the only self-service password change for non-admins.
            var again = await c.PostAsJsonAsync("/api/auth/change-password", new { currentPassword = ApiFactory.UserPassword, newPassword = "Other#Pass456" });
            Assert.Equal(HttpStatusCode.Forbidden, again.StatusCode);

            // Every role reaches its own dashboard after the first sign-in.
            await (await s.BusDriver.GetAsync("/api/dashboard/bus-driver")).EnsureOk();
            await (await s.TruckDriver.GetAsync("/api/dashboard/truck-driver")).EnsureOk();
            await (await s.Employee1.GetAsync("/api/dashboard/employee")).EnsureOk();
            await (await s.Admin.GetAsync("/api/dashboard/manager")).EnsureOk();
        }

        [Fact]
        public async Task New_accounts_need_a_password_and_a_unique_email()
        {
            var s = await Scenario.CreateAsync(f);
            var noPassword = await s.Admin.PostAsJsonAsync("/api/employees", new { name = "No Pass", phone = "01200000010", pickupLocation = "Giza", companyId = s.CompanyId, email = NewMail("nopass") });
            Assert.Equal(HttpStatusCode.BadRequest, noPassword.StatusCode);

            var mail = NewMail("dup");
            await s.Admin.PostOk("/api/employees", new { name = "One", phone = "01200000011", pickupLocation = "Giza", companyId = s.CompanyId, email = mail, password = ApiFactory.TempPassword }, HttpStatusCode.Created);
            var dup = await s.Admin.PostAsJsonAsync("/api/employees", new { name = "Two", phone = "01200000012", pickupLocation = "Giza", companyId = s.CompanyId, email = mail.ToUpperInvariant(), password = ApiFactory.TempPassword });
            Assert.Equal(HttpStatusCode.Conflict, dup.StatusCode);
            var body = await dup.Json();
            Assert.True(body.GetProperty("errors").TryGetProperty("Email", out _));
            Assert.False(await InDb(db => db.Employees.AnyAsync(e => e.Name == "Two" && e.CompanyId == s.CompanyId))); // rolled back
        }

        [Fact]
        public async Task A_failed_create_leaves_no_half_made_account()
        {
            var s = await Scenario.CreateAsync(f);
            var mail = NewMail("rollback");
            // Licence number already used by the scenario's bus driver → the whole create is rolled back.
            var licence = await InDb(db => db.BusDrivers.Where(d => d.Id == s.BusDriverId).Select(d => d.LicenseNumber).SingleAsync());
            var res = await s.Admin.PostAsJsonAsync("/api/bus-drivers", new { name = "Clash", type = "D", licenseNumber = licence, phone = "01000000003", companyId = s.CompanyId, email = mail, password = ApiFactory.TempPassword });
            Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
            Assert.True((await res.Json()).GetProperty("errors").TryGetProperty("LicenseNumber", out _));
            Assert.False(await InDb(db => db.Users.AnyAsync(u => u.Email == mail)));
            Assert.False(await InDb(db => db.BusDrivers.AnyAsync(d => d.Name == "Clash" && d.CompanyId == s.CompanyId)));
            Assert.NotEqual(HttpStatusCode.OK, (await Login(mail, ApiFactory.TempPassword)).StatusCode);
        }

        [Fact]
        public async Task Only_the_administrator_creates_accounts()
        {
            var s = await Scenario.CreateAsync(f);
            foreach (var c in new[] { s.Supervisor, s.BusDriver, s.TruckDriver, s.Employee1 })
            {
                Assert.Equal(HttpStatusCode.Forbidden, (await c.PostAsJsonAsync("/api/users", new { role = "Employee", fullName = "X", email = NewMail("x"), password = ApiFactory.TempPassword, companyId = s.CompanyId })).StatusCode);
                Assert.Equal(HttpStatusCode.Forbidden, (await c.PostAsJsonAsync("/api/bus-drivers", new { name = "X", type = "D", licenseNumber = "LX-" + Guid.NewGuid().ToString("N")[..6], phone = "0101010101", email = NewMail("x"), password = ApiFactory.TempPassword })).StatusCode);
            }
        }

        [Fact]
        public async Task Taking_an_assigned_vehicle_needs_confirmation_and_then_moves_it()
        {
            var s = await Scenario.CreateAsync(f);
            var req = new { name = "Second Bus Driver", type = "D", licenseNumber = "BL2-" + Guid.NewGuid().ToString("N")[..8], phone = "01000000004", companyId = s.CompanyId, email = NewMail("bus2"), password = ApiFactory.TempPassword, vehicleId = s.BusId, reassignVehicle = false };
            var conflict = await s.Admin.PostAsJsonAsync("/api/bus-drivers", req);
            Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);
            var problem = await conflict.Json();
            Assert.Equal("vehicle_assigned", problem.GetProperty("code").GetString());
            Assert.StartsWith("Bus Driver ", problem.GetProperty("assignedTo").GetString());
            Assert.False(await InDb(db => db.Users.AnyAsync(u => u.Email == req.email))); // nothing was created

            var moved = await s.Admin.PostOk("/api/bus-drivers", req with { reassignVehicle = true }, HttpStatusCode.Created);
            var drivers = await InDb(db => db.Buses.Where(b => b.Id == s.BusId).SelectMany(b => b.busDrivers!).Select(d => d.Id).ToListAsync());
            Assert.Equal(new[] { moved.Id() }, drivers);
            Assert.Empty((await s.Admin.GetOk($"/api/bus-drivers/{s.BusDriverId}")).GetProperty("vehicles").EnumerateArray());
        }

        [Fact]
        public async Task A_vehicle_has_at_most_one_driver()
        {
            var s = await Scenario.CreateAsync(f);
            var other = await s.Admin.PostOk("/api/truck-drivers", new { name = "Spare Truck Driver", type = "C", licenseNumber = "TL2-" + Guid.NewGuid().ToString("N")[..8], phone = "01000000005", companyId = s.CompanyId, email = NewMail("truck2"), password = ApiFactory.TempPassword }, HttpStatusCode.Created);
            var plate = (await s.Admin.GetOk($"/api/trucks/{s.TruckId}")).GetProperty("plateNumber").GetString();

            var two = await s.Admin.PutAsJsonAsync($"/api/trucks/{s.TruckId}", new { plateNumber = plate, capacity = 5000, isActive = true, driverIds = new[] { s.TruckDriverId, other.Id() } });
            Assert.Equal(HttpStatusCode.BadRequest, two.StatusCode);

            var replace = await s.Admin.PutAsJsonAsync($"/api/trucks/{s.TruckId}", new { plateNumber = plate, capacity = 5000, isActive = true, driverIds = new[] { other.Id() } });
            Assert.Equal(HttpStatusCode.Conflict, replace.StatusCode);
            Assert.Equal("vehicle_assigned", (await replace.Json()).GetProperty("code").GetString());

            await (await s.Admin.PutAsJsonAsync($"/api/trucks/{s.TruckId}", new { plateNumber = plate, capacity = 5000, isActive = true, driverIds = new[] { other.Id() }, reassignDriver = true })).EnsureOk();
            var drivers = await InDb(db => db.Trucks.Where(t => t.Id == s.TruckId).SelectMany(t => t.truckDrivers!).Select(d => d.Id).ToListAsync());
            Assert.Equal(new[] { other.Id() }, drivers);
        }

        [Fact]
        public async Task Administrator_changes_email_resets_password_and_deactivates()
        {
            var s = await Scenario.CreateAsync(f);
            var mail = NewMail("staff");
            var e = await s.Admin.PostOk("/api/employees", new { name = "Staff", phone = "01200000013", pickupLocation = "Maadi", companyId = s.CompanyId, email = mail, password = ApiFactory.TempPassword }, HttpStatusCode.Created);
            var userId = e.GetProperty("userId").GetString()!;
            await f.SignInFirstTimeAsync(mail);

            // Email change: the old address stops working, the new one works with the same password.
            var newMail = NewMail("staff-new");
            await (await s.Admin.PutAsJsonAsync($"/api/employees/{e.Id()}", new { name = "Staff", phone = "01200000013", pickupLocation = "Maadi", email = newMail, isActive = true })).EnsureOk();
            Assert.NotEqual(HttpStatusCode.OK, (await Login(mail, ApiFactory.UserPassword)).StatusCode);
            await (await Login(newMail, ApiFactory.UserPassword)).EnsureOk();
            Assert.Equal(newMail, (await s.Admin.GetOk($"/api/users/{userId}")).GetProperty("email").GetString());

            // Reset: the administrator's new password works and must be changed again.
            Assert.Equal(HttpStatusCode.NoContent, (await s.Admin.PostAsJsonAsync($"/api/users/{userId}/reset-password", new { newPassword = "Reset#Pass789" })).StatusCode);
            Assert.NotEqual(HttpStatusCode.OK, (await Login(newMail, ApiFactory.UserPassword)).StatusCode);
            var afterReset = await (await Login(newMail, "Reset#Pass789")).Json();
            Assert.True(afterReset.GetProperty("user").GetProperty("mustChangePassword").GetBoolean());

            // Deactivating the employee also blocks the login.
            await (await s.Admin.PutAsJsonAsync($"/api/employees/{e.Id()}", new { name = "Staff", phone = "01200000013", pickupLocation = "Maadi", email = newMail, isActive = false })).EnsureOk();
            Assert.NotEqual(HttpStatusCode.OK, (await Login(newMail, "Reset#Pass789")).StatusCode);
            Assert.False(await InDb(db => db.Users.Where(u => u.Id == userId).Select(u => u.IsActive).SingleAsync()));
        }

        [Fact]
        public async Task An_older_employee_without_a_login_can_be_given_one()
        {
            var s = await Scenario.CreateAsync(f);
            // Employees created before logins were mandatory exist only as records.
            var legacyId = await InDb(async db =>
            {
                var emp = new Employee { Name = "Older Employee", Phone = "01200000014", PickupLocation = "Shubra", CompanyId = s.CompanyId };
                db.Employees.Add(emp);
                await db.SaveChangesAsync();
                return emp.Id;
            });
            Assert.False((await s.Admin.GetOk($"/api/employees/{legacyId}")).GetProperty("hasAccount").GetBoolean());

            var mail = NewMail("older");
            var account = await s.Admin.PostOk($"/api/employees/{legacyId}/login", new { email = mail, password = ApiFactory.TempPassword });
            Assert.Equal(legacyId, account.GetProperty("employeeId").GetInt32());
            Assert.True((await s.Admin.GetOk($"/api/employees/{legacyId}")).GetProperty("hasAccount").GetBoolean());
            await f.SignInFirstTimeAsync(mail);

            // A second login for the same person is refused.
            Assert.Equal(HttpStatusCode.Conflict, (await s.Admin.PostAsJsonAsync($"/api/employees/{legacyId}/login", new { email = NewMail("again"), password = ApiFactory.TempPassword })).StatusCode);
        }

        [Fact]
        public async Task Until_the_first_password_change_only_the_auth_endpoints_work()
        {
            var s = await Scenario.CreateAsync(f);
            var mail = NewMail("gate");
            await s.Admin.PostOk("/api/employees", new { name = "Gate Test", phone = "01200000015", pickupLocation = "Dokki", companyId = s.CompanyId, email = mail, password = ApiFactory.TempPassword }, HttpStatusCode.Created);
            var c = f.Client();
            var login = await (await c.PostAsJsonAsync("/api/auth/login", new { email = mail, password = ApiFactory.TempPassword })).Json();
            c.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", login.GetProperty("accessToken").GetString());

            await c.GetOk("/api/auth/me");
            foreach (var url in new[] { "/api/dashboard/employee", "/api/notifications", "/api/conversations/contacts" })
            {
                var res = await c.GetAsync(url);
                Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
                Assert.Equal("password_change_required", (await res.Json()).GetProperty("code").GetString());
            }
            Assert.Equal(HttpStatusCode.Forbidden, (await c.PostAsJsonAsync("/api/reports", new { type = "Complaint", title = "Too early", description = "x" })).StatusCode);

            var changed = await (await c.PostAsJsonAsync("/api/auth/change-password", new { currentPassword = ApiFactory.TempPassword, newPassword = ApiFactory.UserPassword })).Json();
            c.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", changed.GetProperty("accessToken").GetString());
            await (await c.GetAsync("/api/dashboard/employee")).EnsureOk();

            // After an administrator reset the person is gated again until they choose a new password.
            var same = await f.SignInFirstTimeAsync(await ResetAndGetEmail(s, mail), "Reset#Pass789", "Mine#Pass456");
            await (await same.GetAsync("/api/dashboard/employee")).EnsureOk();
        }

        private async Task<string> ResetAndGetEmail(Scenario s, string email)
        {
            var id = await InDb(db => db.Users.Where(u => u.Email == email).Select(u => u.Id).SingleAsync());
            Assert.Equal(HttpStatusCode.NoContent, (await s.Admin.PostAsJsonAsync($"/api/users/{id}/reset-password", new { newPassword = "Reset#Pass789" })).StatusCode);
            return email;
        }

        [Fact]
        public async Task Only_the_administrator_can_edit_their_own_profile()
        {
            var s = await Scenario.CreateAsync(f);
            foreach (var c in new[] { s.BusDriver, s.TruckDriver, s.Employee1 })
                Assert.Equal(HttpStatusCode.Forbidden, (await c.PutAsJsonAsync("/api/auth/me", new { fullName = "Changed Name", phoneNumber = "0100" })).StatusCode);
            Assert.Equal("Changed Admin", (await (await s.Admin.PutAsJsonAsync("/api/auth/me", new { fullName = "Changed Admin", phoneNumber = "0100" })).Json()).GetProperty("fullName").GetString());
            await (await s.Admin.PutAsJsonAsync("/api/auth/me", new { fullName = "Admin", phoneNumber = (string?)null })).EnsureOk();
        }

        [Fact]
        public async Task Deleting_removes_both_the_login_and_the_record()
        {
            var s = await Scenario.CreateAsync(f);
            var mail = NewMail("gone");
            var d = await s.Admin.PostOk("/api/truck-drivers", new { name = "Short Stay", type = "C", licenseNumber = "TL3-" + Guid.NewGuid().ToString("N")[..8], phone = "01000000006", companyId = s.CompanyId, email = mail, password = ApiFactory.TempPassword }, HttpStatusCode.Created);
            var userId = d.GetProperty("userId").GetString()!;
            Assert.Equal(HttpStatusCode.NoContent, (await s.Admin.DeleteAsync($"/api/truck-drivers/{d.Id()}")).StatusCode);
            Assert.False(await InDb(db => db.Users.AnyAsync(u => u.Id == userId)));
            Assert.False(await InDb(db => db.TruckDrivers.AnyAsync(x => x.Id == d.Id())));
            Assert.NotEqual(HttpStatusCode.OK, (await Login(mail, ApiFactory.TempPassword)).StatusCode);
        }
    }
}
