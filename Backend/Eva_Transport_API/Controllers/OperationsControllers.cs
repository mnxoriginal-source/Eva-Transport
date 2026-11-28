using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Eva_Transport_API.Controllers
{
    [ApiController, Route("api/reports"), Authorize]
    public sealed class ReportsController(IReportService reports) : ControllerBase
    {
        [HttpGet] public Task<PagedResult<ReportDto>> List([FromQuery] ReportQuery q, CancellationToken ct) => reports.ListAsync(q, ct);
        [HttpGet("stats")] public Task<ReportStatsDto> Stats([FromQuery] int? companyId, CancellationToken ct) => reports.StatsAsync(companyId, ct);
        [HttpGet("{id:int}")] public Task<ReportDetailDto> Get(int id, CancellationToken ct) => reports.GetAsync(id, ct);

        [HttpPost]
        public async Task<ActionResult<ReportDetailDto>> Create(CreateReportRequest req, CancellationToken ct)
        {
            var r = await reports.CreateAsync(req, ct);
            return CreatedAtAction(nameof(Get), new { id = r.Report.Id }, r);
        }

        [HttpPut("{id:int}")] public Task<ReportDetailDto> Update(int id, UpdateReportRequest req, CancellationToken ct) => reports.UpdateAsync(id, req, ct);
        [HttpPost("{id:int}/assign"), Authorize(Roles = Roles.AdminOrSupervisor)] public Task<ReportDetailDto> Assign(int id, AssignReportRequest req, CancellationToken ct) => reports.AssignAsync(id, req, ct);
        [HttpPost("{id:int}/status")] public Task<ReportDetailDto> Status(int id, ReportStatusRequest req, CancellationToken ct) => reports.ChangeStatusAsync(id, req, ct);
        [HttpPost("{id:int}/comments")] public Task<ReportDetailDto> Comment(int id, ReportCommentRequest req, CancellationToken ct) => reports.CommentAsync(id, req, ct);
        [HttpDelete("{id:int}"), Authorize(Roles = Roles.Admin)] public async Task<IActionResult> Delete(int id, CancellationToken ct) { await reports.DeleteAsync(id, ct); return NoContent(); }

        /// <summary>Upload one attachment (jpg, jpeg, png, webp, pdf; max 10 MB by default).</summary>
        [HttpPost("{id:int}/attachments"), RequestSizeLimit(12 * 1024 * 1024), Consumes("multipart/form-data")]
        public Task<AttachmentDto> Upload(int id, IFormFile file, CancellationToken ct) => reports.AddAttachmentAsync(id, file, ct);

        [HttpGet("{id:int}/attachments/{attachmentId:int}")]
        public async Task<IActionResult> Download(int id, int attachmentId, CancellationToken ct)
        {
            var (stream, contentType, name) = await reports.OpenAttachmentAsync(id, attachmentId, ct);
            Response.Headers["X-Content-Type-Options"] = "nosniff";
            return File(stream, contentType, name);
        }

        [HttpDelete("{id:int}/attachments/{attachmentId:int}")]
        public async Task<IActionResult> DeleteAttachment(int id, int attachmentId, CancellationToken ct) { await reports.DeleteAttachmentAsync(id, attachmentId, ct); return NoContent(); }
    }

    [ApiController, Route("api/notifications"), Authorize]
    public sealed class NotificationsController(INotificationService notifications) : ControllerBase
    {
        [HttpGet] public Task<PagedResult<NotificationDto>> List([FromQuery] NotificationQuery q, CancellationToken ct) => notifications.ListAsync(q, ct);
        [HttpGet("unread-count")] public async Task<object> Unread(CancellationToken ct) => new { count = await notifications.UnreadCountAsync(ct) };
        [HttpPost("{id:long}/read")] public async Task<IActionResult> Read(long id, CancellationToken ct) { await notifications.MarkReadAsync(id, ct); return NoContent(); }
        [HttpPost("read-all")] public async Task<object> ReadAll(CancellationToken ct) => new { updated = await notifications.MarkAllReadAsync(ct) };
        [HttpDelete("{id:long}")] public async Task<IActionResult> Delete(long id, CancellationToken ct) { await notifications.DeleteAsync(id, ct); return NoContent(); }

        /// <summary>Sends an announcement to users (supervisors: own company only).</summary>
        [HttpPost("broadcast"), Authorize(Roles = Roles.AdminOrSupervisor)]
        public async Task<object> Broadcast(BroadcastRequest req, CancellationToken ct) => new { recipients = await notifications.BroadcastAsync(req, ct) };
    }

    [ApiController, Route("api/conversations"), Authorize]
    public sealed class ConversationsController(IMessagingService messaging, IUserService users) : ControllerBase
    {
        [HttpGet] public Task<IReadOnlyList<ConversationDto>> List(CancellationToken ct) => messaging.ListAsync(ct);
        [HttpGet("contacts")] public Task<IReadOnlyList<ContactDto>> Contacts([FromQuery] string? search, CancellationToken ct) => users.ContactsAsync(search, ct);
        [HttpGet("unread-count")] public async Task<object> Unread(CancellationToken ct) => new { count = await messaging.UnreadTotalAsync(ct) };
        [HttpGet("{id:int}")] public Task<ConversationDto> Get(int id, CancellationToken ct) => messaging.GetAsync(id, ct);
        [HttpPost] public Task<ConversationDto> Create(CreateConversationRequest req, CancellationToken ct) => messaging.CreateAsync(req, ct);
        [HttpGet("{id:int}/messages")] public Task<IReadOnlyList<MessageDto>> Messages(int id, [FromQuery] MessageQuery q, CancellationToken ct) => messaging.MessagesAsync(id, q, ct);
        [HttpPost("{id:int}/messages")] public Task<MessageDto> Send(int id, SendMessageRequest req, CancellationToken ct) => messaging.SendAsync(id, req, ct);
        [HttpPost("{id:int}/read")] public async Task<IActionResult> Read(int id, CancellationToken ct) { await messaging.MarkReadAsync(id, ct); return NoContent(); }
    }

    [ApiController, Route("api/locations"), Authorize]
    public sealed class LocationsController(ILocationService locations) : ControllerBase
    {
        /// <summary>GPS fix from the authenticated driver's device for the vehicle assigned to them.</summary>
        [HttpPost, Authorize(Roles = Roles.Drivers), EnableRateLimiting(RateLimits.Gps)]
        public Task<VehicleLocationDto> Post(LocationUpdateRequest req, CancellationToken ct) => locations.RecordAsync(req, ct);

        /// <summary>Everything the caller may see on the map: vehicles (last known position), routes and pickup points.</summary>
        [HttpGet("map")] public Task<MapDataDto> Map([FromQuery] int? companyId, CancellationToken ct) => locations.MapAsync(companyId, ct);

        [HttpGet("{vehicle:regex(^(bus|truck)$)}/{id:int}/history"), Authorize(Roles = Roles.AdminOrSupervisor + "," + Roles.Drivers)]
        public Task<IReadOnlyList<LocationPointDto>> History(string vehicle, int id, [FromQuery] LocationHistoryQuery q, CancellationToken ct)
            => locations.HistoryAsync(vehicle == "bus" ? VehicleType.Bus : VehicleType.Truck, id, q, ct);
    }

    [ApiController, Route("api/geocoding"), Authorize, EnableRateLimiting(RateLimits.Geocoding)]
    public sealed class GeocodingController(IGeocodingService geo) : ControllerBase
    {
        [HttpGet("search")] public Task<IReadOnlyList<GeocodeResultDto>> Search([FromQuery] string q, CancellationToken ct) => geo.SearchAsync(q ?? string.Empty, ct);

        [HttpGet("reverse")]
        public async Task<ActionResult<GeocodeResultDto>> Reverse([FromQuery] double lat, [FromQuery] double lng, CancellationToken ct)
        {
            if (lat is < -90 or > 90 || lng is < -180 or > 180) throw new BadRequestException("Invalid coordinates.");
            var r = await geo.ReverseAsync(lat, lng, ct);
            return r is null ? NotFound() : r;
        }
    }

    [ApiController, Route("api/dashboard"), Authorize]
    public sealed class DashboardController(IDashboardService dashboards) : ControllerBase
    {
        [HttpGet("manager"), Authorize(Roles = Roles.AdminOrSupervisor)] public Task<ManagerDashboardDto> Manager([FromQuery] int? companyId, CancellationToken ct) => dashboards.ManagerAsync(companyId, ct);
        [HttpGet("bus-driver"), Authorize(Roles = Roles.BusDriver)] public Task<BusDriverDashboardDto> BusDriver(CancellationToken ct) => dashboards.BusDriverAsync(ct);
        [HttpGet("truck-driver"), Authorize(Roles = Roles.TruckDriver)] public Task<TruckDriverDashboardDto> TruckDriver(CancellationToken ct) => dashboards.TruckDriverAsync(ct);
        [HttpGet("employee"), Authorize(Roles = Roles.Employee)] public Task<EmployeeDashboardDto> Employee(CancellationToken ct) => dashboards.EmployeeAsync(ct);
        [HttpGet("system-status"), Authorize(Roles = Roles.Admin)] public Task<SystemStatusDto> System(CancellationToken ct) => dashboards.SystemStatusAsync(ct);
        [HttpGet("database")] public DatabaseInfoDto Database() => dashboards.DatabaseInfo();
    }
}
