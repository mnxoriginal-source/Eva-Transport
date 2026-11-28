using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Eva_Transport_API.Controllers
{
    [ApiController, Route("api/users"), Authorize(Roles = Roles.Admin)]
    public sealed class UsersController(IUserService users) : ControllerBase
    {
        [HttpGet] public Task<PagedResult<UserDto>> List([FromQuery] UserQuery q, CancellationToken ct) => users.ListAsync(q, ct);
        [HttpGet("{id}")] public Task<AccountDto> Get(string id, CancellationToken ct) => users.GetAsync(id, ct);

        /// <summary>
        /// Creates the login (email + password) and, for non-admins, the Employee / BusDriver / TruckDriver record and the
        /// vehicle assignment in ONE transaction. The person must change the password at first sign-in.
        /// </summary>
        [HttpPost]
        public async Task<ActionResult<AccountDto>> Create(AccountRequest req, CancellationToken ct)
        {
            var a = await users.CreateAsync(req, ct);
            return CreatedAtAction(nameof(Get), new { id = a.Id }, a);
        }

        [HttpPut("{id}")] public Task<AccountDto> Update(string id, AccountRequest req, CancellationToken ct) => users.UpdateAsync(id, req, ct);
        [HttpPost("{id}/activate")] public Task<AccountDto> Activate(string id, CancellationToken ct) => users.SetActiveAsync(id, true, ct);
        [HttpPost("{id}/deactivate")] public Task<AccountDto> Deactivate(string id, CancellationToken ct) => users.SetActiveAsync(id, false, ct);

        /// <summary>Sets a new password chosen by the administrator; all sessions of that user are revoked.</summary>
        [HttpPost("{id}/reset-password")]
        public async Task<IActionResult> ResetPassword(string id, AdminResetPasswordRequest req, CancellationToken ct) { await users.ResetPasswordAsync(id, req.NewPassword, ct); return NoContent(); }

        /// <summary>Deletes the login and its employee/driver record (409 if the account has history – deactivate instead).</summary>
        [HttpDelete("{id}")] public async Task<IActionResult> Delete(string id, CancellationToken ct) { await users.DeleteAsync(id, ct); return NoContent(); }
    }

    [ApiController, Route("api/companies"), Authorize]
    public sealed class CompaniesController(ICompanyService companies) : ControllerBase
    {
        [HttpGet] public Task<PagedResult<CompanyDto>> List([FromQuery] CompanyQuery q, CancellationToken ct) => companies.ListAsync(q, ct);
        [HttpGet("{id:int}")] public Task<CompanyDto> Get(int id, CancellationToken ct) => companies.GetAsync(id, ct);

        [HttpPost, Authorize(Roles = Roles.Admin)]
        public async Task<ActionResult<CompanyDto>> Create(CompanyRequest req, CancellationToken ct)
        {
            var c = await companies.CreateAsync(req, ct);
            return CreatedAtAction(nameof(Get), new { id = c.Id }, c);
        }

        [HttpPut("{id:int}"), Authorize(Roles = Roles.Admin)] public Task<CompanyDto> Update(int id, CompanyRequest req, CancellationToken ct) => companies.UpdateAsync(id, req, ct);

        /// <summary>Deletes the company and ALL its data (fleet, people, trips, reports, accounts, messages) in one transaction.</summary>
        [HttpDelete("{id:int}"), Authorize(Roles = Roles.Admin)]
        public async Task<IActionResult> Delete(int id, CancellationToken ct) { await companies.DeleteAsync(id, ct); return NoContent(); }
    }

    [ApiController, Route("api/employees"), Authorize(Roles = Roles.Admin + "," + Roles.Supervisor + "," + Roles.BusDriver + "," + Roles.Employee)]
    public sealed class EmployeesController(IEmployeeService employees) : ControllerBase
    {
        [HttpGet] public Task<PagedResult<EmployeeDto>> List([FromQuery] EmployeeQuery q, CancellationToken ct) => employees.ListAsync(q, ct);
        [HttpGet("{id:int}")] public Task<EmployeeDto> Get(int id, CancellationToken ct) => employees.GetAsync(id, ct);

        /// <summary>Adds an employee AND their login (email + password required).</summary>
        [HttpPost, Authorize(Roles = Roles.Admin)]
        public async Task<ActionResult<EmployeeDto>> Create(EmployeeRequest req, CancellationToken ct)
        {
            var e = await employees.CreateAsync(req, ct);
            return CreatedAtAction(nameof(Get), new { id = e.Id }, e);
        }

        [HttpPut("{id:int}"), Authorize(Roles = Roles.Admin)] public Task<EmployeeDto> Update(int id, EmployeeRequest req, CancellationToken ct) => employees.UpdateAsync(id, req, ct);
        [HttpDelete("{id:int}"), Authorize(Roles = Roles.Admin)] public async Task<IActionResult> Delete(int id, CancellationToken ct) { await employees.DeleteAsync(id, ct); return NoContent(); }

        /// <summary>Gives an existing employee without a login (created before logins were mandatory) an email + password.</summary>
        [HttpPost("{id:int}/login"), Authorize(Roles = Roles.Admin)]
        public Task<AccountDto> CreateLogin(int id, CreateLoginRequest req, [FromServices] IUserService users, CancellationToken ct) => users.CreateLoginForRecordAsync(Roles.Employee, id, req, ct);
    }

    public abstract class VehicleControllerBase(IVehicleService vehicles, VehicleType type) : ControllerBase
    {
        [HttpGet] public Task<PagedResult<VehicleDto>> List([FromQuery] VehicleQuery q, CancellationToken ct) => vehicles.ListAsync(type, q, ct);
        [HttpGet("{id:int}")] public Task<VehicleDto> Get(int id, CancellationToken ct) => vehicles.GetAsync(type, id, ct);

        [HttpPost, Authorize(Roles = Roles.Admin)]
        public async Task<ActionResult<VehicleDto>> Create(VehicleRequest req, CancellationToken ct)
        {
            var v = await vehicles.CreateAsync(type, req, ct);
            return CreatedAtAction(nameof(Get), new { id = v.Id }, v);
        }

        [HttpPut("{id:int}"), Authorize(Roles = Roles.Admin)] public Task<VehicleDto> Update(int id, VehicleRequest req, CancellationToken ct) => vehicles.UpdateAsync(type, id, req, ct);
        [HttpDelete("{id:int}"), Authorize(Roles = Roles.Admin)] public async Task<IActionResult> Delete(int id, CancellationToken ct) { await vehicles.DeleteAsync(type, id, ct); return NoContent(); }
    }

    [ApiController, Route("api/buses"), Authorize(Roles = Roles.Admin + "," + Roles.Supervisor + "," + Roles.BusDriver)]
    public sealed class BusesController(IVehicleService v) : VehicleControllerBase(v, VehicleType.Bus);

    [ApiController, Route("api/trucks"), Authorize(Roles = Roles.Admin + "," + Roles.Supervisor + "," + Roles.TruckDriver)]
    public sealed class TrucksController(IVehicleService v) : VehicleControllerBase(v, VehicleType.Truck);

    public abstract class DriverControllerBase(IDriverService drivers, VehicleType type) : ControllerBase
    {
        [HttpGet] public Task<PagedResult<DriverDto>> List([FromQuery] DriverQuery q, CancellationToken ct) => drivers.ListAsync(type, q, ct);
        [HttpGet("{id:int}")] public Task<DriverDto> Get(int id, CancellationToken ct) => drivers.GetAsync(type, id, ct);

        [HttpPost, Authorize(Roles = Roles.Admin)]
        public async Task<ActionResult<DriverDto>> Create(DriverRequest req, CancellationToken ct)
        {
            var d = await drivers.CreateAsync(type, req, ct);
            return CreatedAtAction(nameof(Get), new { id = d.Id }, d);
        }

        [HttpPut("{id:int}"), Authorize(Roles = Roles.Admin)] public Task<DriverDto> Update(int id, DriverRequest req, CancellationToken ct) => drivers.UpdateAsync(type, id, req, ct);
        [HttpDelete("{id:int}"), Authorize(Roles = Roles.Admin)] public async Task<IActionResult> Delete(int id, CancellationToken ct) { await drivers.DeleteAsync(type, id, ct); return NoContent(); }

        /// <summary>Gives an existing driver record without a login an email + password.</summary>
        [HttpPost("{id:int}/login"), Authorize(Roles = Roles.Admin)]
        public Task<AccountDto> CreateLogin(int id, CreateLoginRequest req, [FromServices] IUserService users, CancellationToken ct)
            => users.CreateLoginForRecordAsync(type == VehicleType.Bus ? Roles.BusDriver : Roles.TruckDriver, id, req, ct);
    }

    [ApiController, Route("api/bus-drivers"), Authorize(Roles = Roles.Admin + "," + Roles.Supervisor + "," + Roles.BusDriver)]
    public sealed class BusDriversController(IDriverService d) : DriverControllerBase(d, VehicleType.Bus);

    [ApiController, Route("api/truck-drivers"), Authorize(Roles = Roles.Admin + "," + Roles.Supervisor + "," + Roles.TruckDriver)]
    public sealed class TruckDriversController(IDriverService d) : DriverControllerBase(d, VehicleType.Truck);

    [ApiController, Route("api/maintenance/{vehicle:regex(^(bus|truck)$)}"), Authorize(Roles = Roles.Admin + "," + Roles.Supervisor + "," + Roles.BusDriver + "," + Roles.TruckDriver)]
    public sealed class MaintenanceController(IMaintenanceService maintenance) : ControllerBase
    {
        private static VehicleType T(string v) => v == "bus" ? VehicleType.Bus : VehicleType.Truck;

        [HttpGet] public Task<PagedResult<MaintenanceDto>> List(string vehicle, [FromQuery] MaintenanceQuery q, CancellationToken ct) => maintenance.ListAsync(T(vehicle), q, ct);
        [HttpGet("{id:int}")] public Task<MaintenanceDto> Get(string vehicle, int id, CancellationToken ct) => maintenance.GetAsync(T(vehicle), id, ct);
        [HttpPost] public Task<MaintenanceDto> Create(string vehicle, MaintenanceRequest req, CancellationToken ct) => maintenance.CreateAsync(T(vehicle), req, ct);
        [HttpPut("{id:int}"), Authorize(Roles = Roles.AdminOrSupervisor)] public Task<MaintenanceDto> Update(string vehicle, int id, MaintenanceUpdateRequest req, CancellationToken ct) => maintenance.UpdateAsync(T(vehicle), id, req, ct);
        [HttpDelete("{id:int}"), Authorize(Roles = Roles.AdminOrSupervisor)] public async Task<IActionResult> Delete(string vehicle, int id, CancellationToken ct) { await maintenance.DeleteAsync(T(vehicle), id, ct); return NoContent(); }
    }

    [ApiController, Route("api/bus-trips"), Authorize(Roles = Roles.Admin + "," + Roles.Supervisor + "," + Roles.BusDriver + "," + Roles.Employee)]
    public sealed class BusTripsController(IBusTripService trips, IEtaService eta) : ControllerBase
    {
        [HttpGet] public Task<PagedResult<BusTripDto>> List([FromQuery] TripQuery q, CancellationToken ct) => trips.ListAsync(q, ct);
        [HttpGet("{id:int}")] public Task<BusTripDto> Get(int id, CancellationToken ct) => trips.GetAsync(id, ct);
        /// <summary>Live ETA to the remaining pickup stops (driver, passengers – own stop only – and managers).</summary>
        [HttpGet("{id:int}/eta")] public Task<TripEtaDto> Eta(int id, CancellationToken ct) => eta.GetAsync(id, ct);

        [HttpPost, Authorize(Roles = Roles.AdminOrSupervisor)]
        public async Task<ActionResult<BusTripDto>> Create(BusTripRequest req, CancellationToken ct)
        {
            var t = await trips.CreateAsync(req, ct);
            return CreatedAtAction(nameof(Get), new { id = t.Id }, t);
        }

        [HttpPut("{id:int}"), Authorize(Roles = Roles.AdminOrSupervisor)] public Task<BusTripDto> Update(int id, BusTripRequest req, CancellationToken ct) => trips.UpdateAsync(id, req, ct);
        [HttpPatch("{id:int}/status"), Authorize(Roles = Roles.AdminOrSupervisor + "," + Roles.BusDriver)] public Task<BusTripDto> Status(int id, TripStatusRequest req, CancellationToken ct) => trips.UpdateStatusAsync(id, req, ct);
        [HttpPatch("{id:int}/employees/{employeeId:int}/pickup"), Authorize(Roles = Roles.AdminOrSupervisor + "," + Roles.BusDriver)]
        public Task<BusTripDto> Pickup(int id, int employeeId, PickupStatusRequest req, CancellationToken ct) => trips.UpdatePickupAsync(id, employeeId, req, ct);
        [HttpDelete("{id:int}"), Authorize(Roles = Roles.AdminOrSupervisor)] public async Task<IActionResult> Delete(int id, CancellationToken ct) { await trips.DeleteAsync(id, ct); return NoContent(); }
    }

    [ApiController, Route("api/truck-trips"), Authorize(Roles = Roles.Admin + "," + Roles.Supervisor + "," + Roles.TruckDriver)]
    public sealed class TruckTripsController(ITruckTripService trips) : ControllerBase
    {
        [HttpGet] public Task<PagedResult<TruckTripDto>> List([FromQuery] TripQuery q, CancellationToken ct) => trips.ListAsync(q, ct);
        [HttpGet("{id:int}")] public Task<TruckTripDto> Get(int id, CancellationToken ct) => trips.GetAsync(id, ct);

        [HttpPost, Authorize(Roles = Roles.AdminOrSupervisor)]
        public async Task<ActionResult<TruckTripDto>> Create(TruckTripRequest req, CancellationToken ct)
        {
            var t = await trips.CreateAsync(req, ct);
            return CreatedAtAction(nameof(Get), new { id = t.Id }, t);
        }

        [HttpPut("{id:int}"), Authorize(Roles = Roles.AdminOrSupervisor)] public Task<TruckTripDto> Update(int id, TruckTripRequest req, CancellationToken ct) => trips.UpdateAsync(id, req, ct);
        [HttpPatch("{id:int}/status"), Authorize(Roles = Roles.AdminOrSupervisor + "," + Roles.TruckDriver)] public Task<TruckTripDto> Status(int id, TripStatusRequest req, CancellationToken ct) => trips.UpdateStatusAsync(id, req, ct);
        [HttpDelete("{id:int}"), Authorize(Roles = Roles.AdminOrSupervisor)] public async Task<IActionResult> Delete(int id, CancellationToken ct) { await trips.DeleteAsync(id, ct); return NoContent(); }
    }
}
