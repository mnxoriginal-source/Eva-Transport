using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Eva_Transport_API.Tests
{
    /// <summary>Server notifications carry a translation template + values, so the app can show them in Arabic too.</summary>
    [Collection("api")]
    public sealed class NotificationTextTests(ApiFactory f)
    {
        private static JsonElement Latest(JsonElement list, string key) =>
            list.GetProperty("items").EnumerateArray().First(n => n.TryGetProperty("textKey", out var k) && k.GetString() == key);

        [Fact]
        public async Task Trip_report_and_assignment_notifications_have_a_template_and_values()
        {
            var s = await Scenario.CreateAsync(f);
            var start = DateTime.UtcNow.AddMinutes(30);
            var trip = await s.CreateBusTripAsync(start, s.Employee1Id);

            // assignment → employee: "transportAssigned" with plate, trip id and start time
            var assigned = Latest(await s.Employee1.GetOk("/api/notifications"), "transportAssigned");
            var a = assigned.GetProperty("textArgs");
            Assert.Equal(trip.ToString(), a.GetProperty("id").GetString());
            Assert.StartsWith("BUS-", a.GetProperty("plate").GetString());
            Assert.Equal(start, DateTime.Parse(a.GetProperty("start").GetString()!).ToUniversalTime(), TimeSpan.FromSeconds(1));
            Assert.StartsWith("Transport assigned", assigned.GetProperty("title").GetString()); // English text kept as fallback

            // status change with a note → employee: "busTripStatus" with the raw status (translated by the app)
            var res = await s.BusDriver.PatchAsJsonAsync($"/api/bus-trips/{trip}/status", new { status = "InProgress" }, HttpExtensions.JsonOpts);
            await res.EnsureOk();
            res = await s.BusDriver.PatchAsJsonAsync($"/api/bus-trips/{trip}/status", new { status = "Delayed", note = "Heavy traffic" }, HttpExtensions.JsonOpts);
            await res.EnsureOk();
            var status = Latest(await s.Employee1.GetOk("/api/notifications"), "busTripStatus").GetProperty("textArgs");
            Assert.Equal("Delayed", status.GetProperty("tripStatus").GetString());
            Assert.Equal("Heavy traffic", status.GetProperty("note").GetString());

            // a new report → admin: "reportNew" with type and priority codes
            await s.BusDriver.PostOk("/api/reports", new { type = "BusMaintenance", title = "Brake noise", description = "Front brakes squeal", priority = "High", busId = s.BusId }, HttpStatusCode.Created);
            var rep = Latest(await s.Admin.GetOk("/api/notifications?pageSize=50"), "reportNew").GetProperty("textArgs");
            Assert.Equal("Brake noise", rep.GetProperty("title").GetString());
            Assert.Equal("BusMaintenance", rep.GetProperty("reportType").GetString());
            Assert.Equal("High", rep.GetProperty("priority").GetString());
        }

        [Fact]
        public async Task Broadcasts_keep_the_administrators_own_text_without_a_template()
        {
            var s = await Scenario.CreateAsync(f);
            await (await s.Admin.PostAsJsonAsync("/api/notifications/broadcast", new { title = "Holiday", message = "No trips on Friday", companyId = s.CompanyId })).EnsureStatus(HttpStatusCode.OK);
            var n = (await s.Employee1.GetOk("/api/notifications")).GetProperty("items").EnumerateArray().First(x => x.GetProperty("title").GetString() == "Holiday");
            Assert.True(!n.TryGetProperty("textKey", out var k) || k.ValueKind == JsonValueKind.Null);
        }
    }
}
