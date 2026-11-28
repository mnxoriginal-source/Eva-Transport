using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Eva_Transport_API.Services;
using Fix = Eva_Transport_API.Services.EtaCalculator.Fix;

namespace Eva_Transport_API.Tests
{
    public sealed class EtaCalculatorTests
    {
        private static readonly DateTime Now = new(2026, 11, 28, 8, 0, 0, DateTimeKind.Utc);

        [Fact]
        public void Remaining_distance_goes_through_the_waiting_stops_in_order()
        {
            // bus at 30.00 → stop A 1.11 km north → stop B another 1.11 km north
            var r = EtaCalculator.RemainingMeters(30.00, 31.0, [(30.01, 31.0), (30.02, 31.0)]);
            Assert.InRange(r[0], 1105, 1115);
            Assert.InRange(r[1], 2215, 2230);
            Assert.Empty(EtaCalculator.RemainingMeters(30, 31, []));
        }

        [Fact]
        public void Average_speed_comes_from_distance_over_time_of_the_recent_fixes()
        {
            // 100 m every 10 s = 36 km/h
            var fixes = Enumerable.Range(0, 4).Select(i => new Fix(30 + 0.0009 * (3 - i), 31, null, Now.AddSeconds(-10 * i))).ToList(); // newest first
            Assert.InRange(EtaCalculator.AverageSpeedKmh(fixes)!.Value, 35, 37.5);
            // fixes too close in time → reported speeds
            Assert.Equal(40, EtaCalculator.AverageSpeedKmh([new Fix(30, 31, 40, Now), new Fix(30, 31, 40, Now.AddSeconds(-5))]));
            // fixes older than the 3-minute window are ignored
            Assert.Equal(20, EtaCalculator.AverageSpeedKmh([new Fix(30, 31, 20, Now), new Fix(29, 31, 90, Now.AddMinutes(-10))]));
            Assert.Null(EtaCalculator.AverageSpeedKmh([]));
        }

        [Fact]
        public void No_number_when_GPS_is_older_than_2_minutes_or_the_bus_is_stopped()
        {
            var fresh = new Fix(30, 31, 30, Now.AddSeconds(-30));
            Assert.Equal("Ok", EtaCalculator.Status(fresh, 30, Now));
            Assert.Equal("WaitingForGps", EtaCalculator.Status(fresh with { At = Now.AddMinutes(-2).AddSeconds(-1) }, 30, Now));
            Assert.Equal("WaitingForGps", EtaCalculator.Status(null, null, Now));
            Assert.Equal("Stopped", EtaCalculator.Status(fresh, 1.5, Now));
            Assert.Equal("Stopped", EtaCalculator.Status(fresh, null, Now));
            Assert.Equal(180, EtaCalculator.EtaSeconds(1800, 36)); // 1.8 km at 10 m/s
        }
    }

    [Collection("api")]
    public sealed class EtaApiTests(ApiFactory f)
    {
        // Employee1's pickup point (see Scenario): 30.06, 31.33. Employee2: 30.09, 31.32.
        private static async Task PostFix(Scenario s, double lat, double lng, DateTime at) =>
            await s.BusDriver.PostOk("/api/locations", new { vehicleType = "Bus", vehicleId = s.BusId, latitude = lat, longitude = lng, accuracyMeters = 6, recordedAt = at });

        private static async Task<List<string?>> TextKeys(HttpClient c) =>
            (await c.GetOk("/api/notifications?pageSize=50")).GetProperty("items").EnumerateArray()
                .Select(n => n.TryGetProperty("textKey", out var k) && k.ValueKind == JsonValueKind.String ? k.GetString() : null).ToList();

        [Fact]
        public async Task Running_trip_gives_live_ETA_and_notifies_the_employee_at_1_km_and_on_arrival_once_each()
        {
            var s = await Scenario.CreateAsync(f);
            var trip = await s.CreateBusTripAsync(DateTime.UtcNow.AddMinutes(10), s.Employee1Id, s.Employee2Id);

            // not started yet
            var eta = await s.Employee1.GetOk($"/api/bus-trips/{trip}/eta");
            Assert.Equal("NotRunning", eta.GetProperty("status").GetString());

            await (await s.BusDriver.PatchAsJsonAsync($"/api/bus-trips/{trip}/status", new { status = "InProgress" }, HttpExtensions.JsonOpts)).EnsureOk();
            eta = await s.Employee1.GetOk($"/api/bus-trips/{trip}/eta");
            Assert.Equal("WaitingForGps", eta.GetProperty("status").GetString()); // no GPS yet → no number
            Assert.Equal(JsonValueKind.Null, eta.GetProperty("stops")[0].GetProperty("etaSeconds").ValueKind);

            // bus 2 km south of the stop, driving north 100 m every 10 s (36 km/h)
            var now = DateTime.UtcNow;
            for (var i = 0; i < 4; i++) await PostFix(s, 30.06 - 0.018 + 0.0009 * i, 31.33, now.AddSeconds(-30 + 10 * i));
            eta = await s.Employee1.GetOk($"/api/bus-trips/{trip}/eta");
            Assert.Equal("Ok", eta.GetProperty("status").GetString());
            var stops = eta.GetProperty("stops").EnumerateArray().ToList();
            Assert.Single(stops); // an employee only sees their own stop
            Assert.Equal(s.Employee1Id, stops[0].GetProperty("employeeId").GetInt32());
            var seconds = stops[0].GetProperty("etaSeconds").GetInt32();
            Assert.InRange(seconds, 150, 210); // ≈ 1.73 km at ≈ 36 km/h
            Assert.InRange(eta.GetProperty("speedKmh").GetDouble(), 34, 38);

            // the driver sees every stop, the later one further away; and the next stop
            var driverEta = await s.BusDriver.GetOk($"/api/bus-trips/{trip}/eta");
            var all = driverEta.GetProperty("stops").EnumerateArray().ToList();
            Assert.Equal(2, all.Count);
            Assert.True(all[1].GetProperty("etaSeconds").GetInt32() > all[0].GetProperty("etaSeconds").GetInt32());
            Assert.Equal(s.Employee1Id, driverEta.GetProperty("nextStopEmployeeId").GetInt32());

            // still far: no "approaching" yet
            Assert.DoesNotContain("busApproaching", await TextKeys(s.Employee1));

            // ~800 m away → one "about 1 km away" notification; another fix at ~700 m does not repeat it
            await PostFix(s, 30.06 - 0.0072, 31.33, DateTime.UtcNow.AddSeconds(-5));
            await PostFix(s, 30.06 - 0.0063, 31.33, DateTime.UtcNow);
            var keys = await TextKeys(s.Employee1);
            Assert.Equal(1, keys.Count(k => k == "busApproaching"));

            // at the stop → one "arrived"
            await PostFix(s, 30.0599, 31.33, DateTime.UtcNow);
            await PostFix(s, 30.06, 31.33, DateTime.UtcNow);
            keys = await TextKeys(s.Employee1);
            Assert.Equal(1, keys.Count(k => k == "busArrived"));
            Assert.Equal(1, keys.Count(k => k == "busApproaching"));
        }

        [Fact]
        public async Task Others_cannot_read_a_trips_ETA()
        {
            var s = await Scenario.CreateAsync(f);
            var trip = await s.CreateBusTripAsync(DateTime.UtcNow.AddMinutes(10), s.Employee1Id);
            var other = await Scenario.CreateAsync(f);
            Assert.Equal(HttpStatusCode.Forbidden, (await other.Employee1.GetAsync($"/api/bus-trips/{trip}/eta")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.TruckDriver.GetAsync($"/api/bus-trips/{trip}/eta")).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await s.Admin.GetAsync($"/api/bus-trips/{trip}/eta")).StatusCode);
        }
    }
}
