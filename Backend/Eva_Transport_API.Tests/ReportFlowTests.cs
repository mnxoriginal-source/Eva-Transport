using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Eva_Transport_API.Tests
{
    /// <summary>Part 0.6: employees, bus drivers and truck drivers send reports; the administrator handles them.</summary>
    [Collection("api")]
    public sealed class ReportFlowTests(ApiFactory f)
    {
        private static async Task<bool> HasNotification(HttpClient c, int reportId, string titleStart)
        {
            var list = await c.GetOk("/api/notifications?pageSize=100");
            return list.GetProperty("items").EnumerateArray().Any(n =>
                n.GetProperty("entityType").GetString() == "Report" && n.GetProperty("entityId").GetString() == reportId.ToString()
                && n.GetProperty("title").GetString()!.StartsWith(titleStart));
        }

        [Fact]
        public async Task Each_sender_role_reaches_the_admin_and_hears_back()
        {
            var s = await Scenario.CreateAsync(f);
            var senders = new (string Role, HttpClient Client, object Body)[]
            {
                ("Employee", s.Employee1, new { type = "EmployeeRequest", title = "Move my stop", description = "Please move my pickup to gate 2" }),
                ("BusDriver", s.BusDriver, new { type = "VehicleBreakdown", title = "Flat tyre", description = "Rear left tyre is flat", busId = s.BusId, priority = "High" }),
                ("TruckDriver", s.TruckDriver, new { type = "Operational", title = "Dock closed", description = "Warehouse dock closed on arrival", truckId = s.TruckId }),
            };

            var ids = new List<int>();
            foreach (var (role, client, body) in senders)
            {
                var created = await client.PostOk("/api/reports", body, HttpStatusCode.Created);
                var id = created.GetProperty("report").Id();
                ids.Add(id);

                // The administrator is notified (the UI shows the realtime copy of this as a toast) and sees the report.
                Assert.True(await HasNotification(s.Admin, id, "New report"), $"admin not notified for {role}");
                await s.Admin.GetOk($"/api/reports/{id}");

                // Admin changes the status and replies; the sender is notified of both.
                await s.Admin.PostOk($"/api/reports/{id}/status", new { status = "InProgress", note = "Looking into it" });
                await s.Admin.PostOk($"/api/reports/{id}/comments", new { note = "We will call you today." });
                Assert.True(await HasNotification(client, id, "Report InProgress"), $"{role} not notified of status");
                Assert.True(await HasNotification(client, id, "New comment"), $"{role} not notified of reply");

                var mine = await client.GetOk($"/api/reports/{id}");
                Assert.Equal("InProgress", mine.GetProperty("report").GetProperty("status").GetString());
                Assert.Contains(mine.GetProperty("history").EnumerateArray(), h => h.GetProperty("note").ValueKind == JsonValueKind.String && h.GetProperty("note").GetString() == "We will call you today.");
            }

            // The admin's list contains all three; every sender sees only their own.
            var all = (await s.Admin.GetOk($"/api/reports?companyId={s.CompanyId}&pageSize=100")).GetProperty("items").EnumerateArray().Select(r => r.Id()).ToList();
            Assert.All(ids, id => Assert.Contains(id, all));
            for (var i = 0; i < senders.Length; i++)
            {
                var own = (await senders[i].Client.GetOk("/api/reports?pageSize=100")).GetProperty("items").EnumerateArray().Select(r => r.Id()).ToList();
                Assert.Equal(new[] { ids[i] }, own);
                foreach (var other in ids.Where((_, j) => j != i))
                    Assert.Equal(HttpStatusCode.NotFound, (await senders[i].Client.GetAsync($"/api/reports/{other}")).StatusCode);
            }

            // Senders cannot change the status of their own report (only the administrator handles it).
            Assert.NotEqual(HttpStatusCode.OK, (await s.Employee1.PostAsJsonAsync($"/api/reports/{ids[0]}/status", new { status = "Closed" })).StatusCode);
        }
    }
}
