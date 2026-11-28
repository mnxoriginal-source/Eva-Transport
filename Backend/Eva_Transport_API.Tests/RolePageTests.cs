using System.Net;
using System.Text.Json;

namespace Eva_Transport_API.Tests
{
    /// <summary>Part 0.8: each role's dashboard returns what that person needs, and nothing of other roles.</summary>
    [Collection("api")]
    public sealed class RolePageTests(ApiFactory f)
    {
        [Fact]
        public async Task Each_role_dashboard_has_what_that_person_needs()
        {
            var s = await Scenario.CreateAsync(f);
            var start = DateTime.UtcNow.AddHours(2);
            var busTrip = await s.CreateBusTripAsync(start, s.Employee1Id, s.Employee2Id);
            var truckTrip = (await s.Admin.PostOk("/api/truck-trips", new
            {
                truckId = s.TruckId, truckDriverId = s.TruckDriverId, startTime = start, endTime = start.AddHours(3), cargoDescription = "20 pallets of tiles",
                destinationName = "10th of Ramadan warehouse", destinationLatitude = 30.29, destinationLongitude = 31.74,
            }, HttpStatusCode.Created)).Id();

            // Employee: next trip with bus plate, driver name + phone, departure time and their pickup point.
            var emp = await s.Employee1.GetOk("/api/dashboard/employee");
            var next = emp.GetProperty("nextTrip").GetProperty("trip");
            Assert.Equal(busTrip, next.Id());
            Assert.StartsWith("BUS-", next.GetProperty("busPlateNumber").GetString());
            Assert.StartsWith("Bus Driver ", next.GetProperty("busDriverName").GetString());
            Assert.Equal("01000000001", next.GetProperty("busDriverPhone").GetString());
            Assert.Equal(start, next.GetProperty("startTime").GetDateTime().ToUniversalTime(), TimeSpan.FromSeconds(1));
            Assert.Equal("Nasr City", emp.GetProperty("employee").GetProperty("pickupLocation").GetString());

            // Bus driver: assigned bus and the ordered list of workers to pick up.
            var bd = await s.BusDriver.GetOk("/api/dashboard/bus-driver");
            Assert.Equal(new[] { s.BusId }, bd.GetProperty("buses").EnumerateArray().Select(b => b.Id()));
            var trips = bd.GetProperty("upcomingTrips").EnumerateArray().Concat(bd.GetProperty("currentTrip").ValueKind == JsonValueKind.Object ? [bd.GetProperty("currentTrip")] : []);
            var trip = trips.Single(t => t.Id() == busTrip);
            var detail = await s.BusDriver.GetOk($"/api/bus-trips/{trip.Id()}");
            Assert.Equal(new[] { s.Employee1Id, s.Employee2Id }, detail.GetProperty("employees").EnumerateArray().Select(e => e.GetProperty("employeeId").GetInt32()));

            // Truck driver: assigned truck and the delivery with cargo + destination.
            var td = await s.TruckDriver.GetOk("/api/dashboard/truck-driver");
            Assert.Equal(new[] { s.TruckId }, td.GetProperty("trucks").EnumerateArray().Select(t => t.Id()));
            var delivery = td.GetProperty("todayTrips").EnumerateArray().Concat(td.GetProperty("upcomingTrips").EnumerateArray()).First(t => t.Id() == truckTrip);
            Assert.Equal("20 pallets of tiles", delivery.GetProperty("cargoDescription").GetString());
            Assert.Equal("10th of Ramadan warehouse", delivery.GetProperty("destination").GetProperty("name").GetString());

            // Nobody can open another role's dashboard.
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Employee1.GetAsync("/api/dashboard/bus-driver")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.BusDriver.GetAsync("/api/dashboard/employee")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.TruckDriver.GetAsync("/api/dashboard/manager")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await s.Employee1.GetAsync("/api/dashboard/manager")).StatusCode);
        }
    }
}
