using System.Net;
using System.Net.Http.Json;
using Eva_Transport_API.Services;

namespace Eva_Transport_API.Tests
{
    /// <summary>Fixes from the code review before Part 1.</summary>
    [Collection("api")]
    public sealed class ReviewFixTests(ApiFactory f)
    {
        private static object BusTrip(int busId, int? driverId, DateTime start) => new
        {
            busId, busDriverId = driverId, startTime = start, endTime = start.AddHours(1), routeName = "Check", employeeIds = Array.Empty<int>(),
        };

        private static object TruckTrip(int truckId, int? driverId, DateTime start) => new
        {
            truckId, truckDriverId = driverId, startTime = start, endTime = start.AddHours(1), cargoDescription = "Check",
        };

        [Fact]
        public async Task A_trip_must_be_driven_by_the_vehicles_assigned_driver()
        {
            var s = await Scenario.CreateAsync(f);
            var tag = Guid.NewGuid().ToString("N")[..8];
            var start = DateTime.UtcNow.AddDays(3);

            // A second bus driver with no bus, and a second bus with no driver.
            var otherBd = (await s.Admin.PostOk("/api/bus-drivers", new { name = "Other Bus " + tag, type = "D", licenseNumber = "OB-" + tag, phone = "01000000009", companyId = s.CompanyId, email = $"ob-{tag}@eva.test", password = ApiFactory.TempPassword }, HttpStatusCode.Created)).Id();
            var freeBus = (await s.Admin.PostOk("/api/buses", new { plateNumber = "FREE-" + tag, capacity = 20, companyId = s.CompanyId }, HttpStatusCode.Created)).Id();

            // Wrong driver for an assigned bus → 400 naming the assigned driver, on the driver field.
            var res = await s.Admin.PostAsJsonAsync("/api/bus-trips", BusTrip(s.BusId, otherBd, start));
            Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
            var problem = await res.Json();
            var msg = problem.GetProperty("errors").GetProperty("BusDriverId")[0].GetString()!;
            Assert.Contains("Other Bus " + tag + " is not the driver of bus BUS-", msg);
            Assert.Contains("Its assigned driver is Bus Driver ", msg);

            // A driver for a bus that has no assigned driver → refused too.
            res = await s.Admin.PostAsJsonAsync("/api/bus-trips", BusTrip(freeBus, s.BusDriverId, start));
            Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
            Assert.Contains("has no assigned driver", (await res.Json()).GetProperty("errors").GetProperty("BusDriverId")[0].GetString());

            // The assigned driver, or no driver at all, is accepted.
            var ok = (await s.Admin.PostOk("/api/bus-trips", BusTrip(s.BusId, s.BusDriverId, start), HttpStatusCode.Created)).Id();
            await s.Admin.PostOk("/api/bus-trips", BusTrip(freeBus, null, start), HttpStatusCode.Created);

            // Editing the trip to a wrong driver is refused as well.
            var put = await s.Admin.PutAsJsonAsync($"/api/bus-trips/{ok}", BusTrip(s.BusId, otherBd, start));
            Assert.Equal(HttpStatusCode.BadRequest, put.StatusCode);

            // Trucks follow the same rule.
            var otherTd = (await s.Admin.PostOk("/api/truck-drivers", new { name = "Other Truck " + tag, type = "C", licenseNumber = "OT-" + tag, phone = "01000000008", companyId = s.CompanyId, email = $"ot-{tag}@eva.test", password = ApiFactory.TempPassword }, HttpStatusCode.Created)).Id();
            res = await s.Admin.PostAsJsonAsync("/api/truck-trips", TruckTrip(s.TruckId, otherTd, start));
            Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
            Assert.Contains("is not the driver of truck TRK-", (await res.Json()).GetProperty("errors").GetProperty("TruckDriverId")[0].GetString());
            await s.Admin.PostOk("/api/truck-trips", TruckTrip(s.TruckId, s.TruckDriverId, start), HttpStatusCode.Created);
        }

        [Fact]
        public async Task Database_name_is_reported_to_the_admin_and_dev_flag_to_everyone()
        {
            var s = await Scenario.CreateAsync(f);

            // The test database is not the dev database.
            var status = await s.Admin.GetOk("/api/dashboard/system-status");
            Assert.StartsWith("Eva_Transport_Tests_", status.GetProperty("databaseName").GetString());
            Assert.False(status.GetProperty("isDevDatabase").GetBoolean());

            // Every role can ask whether it is the dev database (for the header badge) – but not for the name.
            foreach (var c in new[] { s.Admin, s.BusDriver, s.TruckDriver, s.Employee1 })
            {
                var info = await c.GetOk("/api/dashboard/database");
                Assert.False(info.GetProperty("isDevDatabase").GetBoolean());
                Assert.False(info.TryGetProperty("databaseName", out _));
            }
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Employee1.GetAsync("/api/dashboard/system-status")).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await f.Client().GetAsync("/api/dashboard/database")).StatusCode);
        }

        [Theory]
        [InlineData("Eva_Transport_API_Dev", true)]
        [InlineData("eva_transport_api_dev", true)]
        [InlineData("Other_Dev", true)]
        [InlineData("Eva_Transport_API", false)]
        [InlineData("Eva_Transport_API_Devices", false)]
        [InlineData("", false)]
        [InlineData(null, false)]
        public void Dev_database_is_recognised_by_name(string? name, bool expected) => Assert.Equal(expected, DevDatabase.Is(name));
    }
}
