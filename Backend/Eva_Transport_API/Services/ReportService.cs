using System.Linq.Expressions;
using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Models.AboutBus;
using Eva_Transport_API.Models.AboutTruck;
using Eva_Transport_API.Models.Reports;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Eva_Transport_API.Services
{
    public interface IReportService
    {
        Task<PagedResult<ReportDto>> ListAsync(ReportQuery q, CancellationToken ct = default);
        Task<ReportDetailDto> GetAsync(int id, CancellationToken ct = default);
        Task<ReportDetailDto> CreateAsync(CreateReportRequest req, CancellationToken ct = default);
        Task<ReportDetailDto> UpdateAsync(int id, UpdateReportRequest req, CancellationToken ct = default);
        Task<ReportDetailDto> AssignAsync(int id, AssignReportRequest req, CancellationToken ct = default);
        Task<ReportDetailDto> ChangeStatusAsync(int id, ReportStatusRequest req, CancellationToken ct = default);
        Task<ReportDetailDto> CommentAsync(int id, ReportCommentRequest req, CancellationToken ct = default);
        Task DeleteAsync(int id, CancellationToken ct = default);
        Task<ReportStatsDto> StatsAsync(int? companyId, CancellationToken ct = default);
        Task<AttachmentDto> AddAttachmentAsync(int id, IFormFile file, CancellationToken ct = default);
        Task<(Stream Stream, string ContentType, string FileName)> OpenAttachmentAsync(int id, int attachmentId, CancellationToken ct = default);
        Task DeleteAttachmentAsync(int id, int attachmentId, CancellationToken ct = default);
    }

    public sealed class ReportService(AppDbContext db, ICurrentUser me, INotificationService notifications, IFileStorage files, IOptions<UploadOptions> uploads) : IReportService
    {
        private static readonly Expression<Func<Report, ReportDto>> ToDto = r => new ReportDto(
            r.Id, r.Type, r.Title, r.Description, r.Priority, r.Status, r.CompanyId, r.company != null ? r.company.Name : null,
            r.BusId, r.bus != null ? r.bus.PlateNumber : null, r.TruckId, r.truck != null ? r.truck.PlateNumber : null,
            r.BusTripId, r.TruckTripId, r.Latitude, r.Longitude,
            r.CreatedByUserId, r.createdBy != null ? r.createdBy.FullName : null, r.AssignedToUserId, r.assignedTo != null ? r.assignedTo.FullName : null,
            r.ResolutionDetails, r.CreatedAt, r.UpdatedAt, r.ResolvedAt, r.ClosedAt, r.attachments.Count);

        private static readonly ReportType[] EmployeeTypes = [ReportType.EmployeeRequest, ReportType.Incident, ReportType.Operational];

        /// <summary>Managers see their company's reports; everyone else sees reports they created or were assigned.</summary>
        private IQueryable<Report> Visible()
        {
            var q = db.Reports.AsNoTracking().AsQueryable();
            if (me.IsAdmin) return q;
            if (me.IsSupervisor) return q.Where(r => r.CompanyId == me.CompanyId);
            var uid = me.UserId;
            return q.Where(r => r.CreatedByUserId == uid || r.AssignedToUserId == uid);
        }

        public async Task<PagedResult<ReportDto>> ListAsync(ReportQuery q, CancellationToken ct = default)
        {
            var query = Visible();
            if (q.CompanyId.HasValue) query = query.Where(r => r.CompanyId == q.CompanyId);
            if (q.Type.HasValue) query = query.Where(r => r.Type == q.Type);
            if (q.Status.HasValue) query = query.Where(r => r.Status == q.Status);
            if (q.Priority.HasValue) query = query.Where(r => r.Priority == q.Priority);
            if (q.BusId.HasValue) query = query.Where(r => r.BusId == q.BusId);
            if (q.TruckId.HasValue) query = query.Where(r => r.TruckId == q.TruckId);
            if (q.AssignedToMe == true) { var uid = me.UserId; query = query.Where(r => r.AssignedToUserId == uid); }
            if (q.CreatedByMe == true) { var uid = me.UserId; query = query.Where(r => r.CreatedByUserId == uid); }
            if (q.From.HasValue) { var f = TripRules.Utc(q.From.Value); query = query.Where(r => r.CreatedAt >= f); }
            if (q.To.HasValue) { var t = TripRules.Utc(q.To.Value); query = query.Where(r => r.CreatedAt <= t); }
            if (!string.IsNullOrWhiteSpace(q.Search)) query = query.Where(r => r.Title.Contains(q.Search) || r.Description.Contains(q.Search));
            var sorts = QueryableExtensions.Sorts<Report>(("createdAt", r => r.CreatedAt), ("priority", r => r.Priority), ("status", r => r.Status), ("title", r => r.Title), ("id", r => r.Id));
            return await query.ApplySort(q, sorts, "createdAt", defaultDescending: true).ToPagedAsync(q, ToDto, ct);
        }

        public async Task<ReportDetailDto> GetAsync(int id, CancellationToken ct = default)
        {
            var report = await Visible().Where(r => r.Id == id).Select(ToDto).FirstOrDefaultAsync(ct) ?? throw new NotFoundException("Report not found.");
            var history = await db.ReportHistory.AsNoTracking().Where(h => h.ReportId == id).OrderBy(h => h.CreatedAt).ThenBy(h => h.Id)
                .Select(h => new ReportHistoryDto(h.Id, h.Action, h.FromStatus, h.ToStatus, h.Note, h.changedBy != null ? h.changedBy.FullName : "", h.CreatedAt)).ToListAsync(ct);
            var attachments = await db.Attachments.AsNoTracking().Where(a => a.ReportId == id).OrderBy(a => a.CreatedAt)
                .Select(a => new AttachmentDto(a.Id, a.OriginalFileName, a.ContentType, a.SizeBytes, a.uploadedBy != null ? a.uploadedBy.FullName : "", a.CreatedAt)).ToListAsync(ct);
            return new ReportDetailDto(report, history, attachments);
        }

        public async Task<ReportDetailDto> CreateAsync(CreateReportRequest req, CancellationToken ct = default)
        {
            var type = req.Type!.Value;
            var companyId = me.RequireWriteCompany(req.CompanyId);
            if (!await db.Companies.AnyAsync(c => c.Id == companyId, ct)) throw new BadRequestException("Company not found.");
            if (me.Role == Roles.Employee && !EmployeeTypes.Contains(type))
                throw new ForbiddenException("Employees can submit requests, incidents and operational reports only.");
            if (type == ReportType.BusMaintenance && req.BusId is null) throw new BadRequestException("A bus is required for bus maintenance reports.");
            if (type == ReportType.TruckMaintenance && req.TruckId is null) throw new BadRequestException("A truck is required for truck maintenance reports.");
            if (type == ReportType.VehicleBreakdown && req.BusId is null && req.TruckId is null) throw new BadRequestException("A vehicle is required for breakdown reports.");
            if (req.BusId.HasValue && req.TruckId.HasValue) throw new BadRequestException("A report can reference either a bus or a truck, not both.");
            if (req.Latitude.HasValue != req.Longitude.HasValue) throw new BadRequestException("Provide both latitude and longitude, or neither.");

            await ValidateReferencesAsync(companyId, req, ct);

            var report = new Report
            {
                Type = type, Title = req.Title.Trim(), Description = req.Description.Trim(), Priority = req.Priority,
                CompanyId = companyId, BusId = req.BusId, TruckId = req.TruckId, BusTripId = req.BusTripId, TruckTripId = req.TruckTripId,
                Latitude = req.Latitude, Longitude = req.Longitude, CreatedByUserId = me.UserId, Status = ReportStatus.Open
            };
            report.history.Add(new ReportHistory { ChangedByUserId = me.UserId, Action = "Created", ToStatus = ReportStatus.Open });

            await using var tx = await db.Database.BeginTransactionAsync(ct);
            db.Reports.Add(report);
            await db.SaveChangesAsync(ct);

            // Maintenance and breakdown reports open a work order on the vehicle.
            if (type is ReportType.BusMaintenance or ReportType.VehicleBreakdown && req.BusId.HasValue)
                db.BusReports.Add(new BusMaintenanceRequest { BusId = req.BusId.Value, IssueDescription = Trunc(report.Description, 1000), RequestDate = DateTime.UtcNow, Priority = req.Priority, ReportId = report.Id, CreatedByUserId = me.UserId });
            if (type is ReportType.TruckMaintenance or ReportType.VehicleBreakdown && req.TruckId.HasValue)
                db.TruckReports.Add(new TruckMaintenanceRequest { TruckId = req.TruckId.Value, IssueDescription = Trunc(report.Description, 1000), RequestDate = DateTime.UtcNow, Priority = req.Priority, ReportId = report.Id, CreatedByUserId = me.UserId });
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            await notifications.NotifyManagersAsync(companyId, NotificationType.Report, $"New report: {report.Title}",
                $"{type} report ({report.Priority}) submitted.", "/reports/" + report.Id, "Report", report.Id.ToString(), me.UserId, ct,
                NotificationText.Of("reportNew", ("title", report.Title), ("reportType", type), ("priority", report.Priority)));
            return await GetAsync(report.Id, ct);
        }

        private async Task ValidateReferencesAsync(int companyId, CreateReportRequest req, CancellationToken ct)
        {
            if (req.BusId.HasValue)
            {
                var bus = await db.Buses.Where(b => b.Id == req.BusId).Select(b => new { b.CompanyId, Drivers = b.busDrivers!.Select(d => d.Id).ToList() }).FirstOrDefaultAsync(ct)
                    ?? throw new BadRequestException("Bus not found.");
                if (bus.CompanyId != companyId) throw new BadRequestException("The bus belongs to another company.");
                if (me.Role == Roles.BusDriver && !bus.Drivers.Contains(me.BusDriverId ?? -1)
                    && !await db.BusTrips.AnyAsync(t => t.BusId == req.BusId && t.BusDriverId == me.BusDriverId, ct))
                    throw new ForbiddenException("You can only report on buses assigned to you.");
                if (me.Role is Roles.TruckDriver) throw new ForbiddenException("Truck drivers cannot report on buses.");
            }
            if (req.TruckId.HasValue)
            {
                var truck = await db.Trucks.Where(b => b.Id == req.TruckId).Select(b => new { b.CompanyId, Drivers = b.truckDrivers!.Select(d => d.Id).ToList() }).FirstOrDefaultAsync(ct)
                    ?? throw new BadRequestException("Truck not found.");
                if (truck.CompanyId != companyId) throw new BadRequestException("The truck belongs to another company.");
                if (me.Role == Roles.TruckDriver && !truck.Drivers.Contains(me.TruckDriverId ?? -1)
                    && !await db.TruckTrips.AnyAsync(t => t.TruckId == req.TruckId && t.TruckDriverId == me.TruckDriverId, ct))
                    throw new ForbiddenException("You can only report on trucks assigned to you.");
                if (me.Role is Roles.BusDriver or Roles.Employee) throw new ForbiddenException("You cannot report on trucks.");
            }
            if (req.BusTripId.HasValue)
            {
                var trip = await db.BusTrips.Where(t => t.Id == req.BusTripId)
                    .Select(t => new { t.bus!.CompanyId, t.BusId, t.BusDriverId, Employees = t.tripEmployees!.Select(a => a.EmployeeId).ToList() }).FirstOrDefaultAsync(ct)
                    ?? throw new BadRequestException("Bus trip not found.");
                if (trip.CompanyId != companyId) throw new BadRequestException("The trip belongs to another company.");
                if (req.BusId.HasValue && req.BusId != trip.BusId) throw new BadRequestException("The trip does not use the selected bus.");
                if (me.Role == Roles.BusDriver && trip.BusDriverId != me.BusDriverId) throw new ForbiddenException("This trip is not assigned to you.");
                if (me.Role == Roles.Employee && !trip.Employees.Contains(me.EmployeeId ?? -1)) throw new ForbiddenException("You are not on this trip.");
            }
            if (req.TruckTripId.HasValue)
            {
                var trip = await db.TruckTrips.Where(t => t.Id == req.TruckTripId).Select(t => new { t.truck!.CompanyId, t.TruckId, t.TruckDriverId }).FirstOrDefaultAsync(ct)
                    ?? throw new BadRequestException("Truck trip not found.");
                if (trip.CompanyId != companyId) throw new BadRequestException("The trip belongs to another company.");
                if (req.TruckId.HasValue && req.TruckId != trip.TruckId) throw new BadRequestException("The trip does not use the selected truck.");
                if (me.Role == Roles.TruckDriver && trip.TruckDriverId != me.TruckDriverId) throw new ForbiddenException("This trip is not assigned to you.");
                if (me.Role is Roles.BusDriver or Roles.Employee) throw new ForbiddenException("You cannot reference truck trips.");
            }
        }

        private async Task<Report> LoadForWriteAsync(int id, CancellationToken ct)
        {
            var r = await db.Reports.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException("Report not found.");
            var canSee = me.IsAdmin || (me.IsSupervisor && r.CompanyId == me.CompanyId) || r.CreatedByUserId == me.UserId || r.AssignedToUserId == me.UserId;
            if (!canSee) throw new NotFoundException("Report not found.");
            return r;
        }

        private bool IsManagerOf(Report r) => me.IsAdmin || (me.IsSupervisor && r.CompanyId == me.CompanyId);

        public async Task<ReportDetailDto> UpdateAsync(int id, UpdateReportRequest req, CancellationToken ct = default)
        {
            var r = await LoadForWriteAsync(id, ct);
            var isCreator = r.CreatedByUserId == me.UserId;
            if (!IsManagerOf(r) && !(isCreator && r.Status == ReportStatus.Open))
                throw new ForbiddenException("Only managers can edit a report after it has been reviewed.");
            if (r.Status is ReportStatus.Closed) throw new BadRequestException("Closed reports cannot be edited.");
            r.Title = req.Title.Trim(); r.Description = req.Description.Trim(); r.Priority = req.Priority; r.UpdatedAt = DateTime.UtcNow;
            db.ReportHistory.Add(new ReportHistory { ReportId = id, ChangedByUserId = me.UserId, Action = "Edited" });
            await db.SaveChangesAsync(ct);
            return await GetAsync(id, ct);
        }

        public async Task<ReportDetailDto> AssignAsync(int id, AssignReportRequest req, CancellationToken ct = default)
        {
            var r = await LoadForWriteAsync(id, ct);
            if (!IsManagerOf(r)) throw new ForbiddenException("Only supervisors and administrators can assign reports.");
            if (r.Status is ReportStatus.Closed or ReportStatus.Rejected) throw new BadRequestException("Closed or rejected reports cannot be assigned.");
            var assignee = await db.Users.Where(u => u.Id == req.AssignedToUserId).Select(u => new { u.Id, u.FullName, u.IsActive, u.CompanyId }).FirstOrDefaultAsync(ct)
                ?? throw new BadRequestException("Assignee not found.");
            if (!assignee.IsActive) throw new BadRequestException("The assignee account is not active.");
            if (assignee.CompanyId is not null && assignee.CompanyId != r.CompanyId) throw new BadRequestException("The assignee belongs to another company.");

            var from = r.Status;
            r.AssignedToUserId = assignee.Id;
            if (r.Status is ReportStatus.Open or ReportStatus.UnderReview) r.Status = ReportStatus.Assigned;
            r.UpdatedAt = DateTime.UtcNow;
            db.ReportHistory.Add(new ReportHistory { ReportId = id, ChangedByUserId = me.UserId, Action = "Assigned", FromStatus = from, ToStatus = r.Status, Note = Join($"Assigned to {assignee.FullName}.", req.Note) });
            await db.SaveChangesAsync(ct);

            await notifications.NotifyAsync([assignee.Id], NotificationType.Assignment, $"Report assigned: {r.Title}", "A report has been assigned to you.", "/reports/" + id, "Report", id.ToString(), ct,
                NotificationText.Of("reportAssignedToYou", ("title", r.Title)));
            if (r.CreatedByUserId != me.UserId && r.CreatedByUserId != assignee.Id)
                await notifications.NotifyAsync([r.CreatedByUserId], NotificationType.ReportUpdate, $"Report update: {r.Title}", $"Your report was assigned to {assignee.FullName}.", "/reports/" + id, "Report", id.ToString(), ct,
                    NotificationText.Of("reportAssigned", ("title", r.Title), ("assignee", assignee.FullName)));
            return await GetAsync(id, ct);
        }

        public static bool CanTransition(ReportStatus from, ReportStatus to) => (from, to) switch
        {
            (ReportStatus.Open, ReportStatus.UnderReview or ReportStatus.Assigned or ReportStatus.InProgress or ReportStatus.Resolved or ReportStatus.Rejected) => true,
            (ReportStatus.UnderReview, ReportStatus.Assigned or ReportStatus.InProgress or ReportStatus.Resolved or ReportStatus.Rejected) => true,
            (ReportStatus.Assigned, ReportStatus.InProgress or ReportStatus.Resolved or ReportStatus.Rejected) => true,
            (ReportStatus.InProgress, ReportStatus.Resolved or ReportStatus.Rejected) => true,
            (ReportStatus.Resolved, ReportStatus.Closed or ReportStatus.InProgress) => true,
            (ReportStatus.Rejected, ReportStatus.Closed or ReportStatus.Open) => true,
            _ => false
        };

        public async Task<ReportDetailDto> ChangeStatusAsync(int id, ReportStatusRequest req, CancellationToken ct = default)
        {
            var r = await LoadForWriteAsync(id, ct);
            var to = req.Status!.Value;
            var manager = IsManagerOf(r);
            var assignee = r.AssignedToUserId == me.UserId;
            if (!manager && !(assignee && to is ReportStatus.InProgress or ReportStatus.Resolved))
                throw new ForbiddenException("You are not allowed to change this report's status.");
            if (!CanTransition(r.Status, to)) throw new BadRequestException($"Cannot change report status from {r.Status} to {to}.");
            if (to == ReportStatus.Resolved && string.IsNullOrWhiteSpace(req.ResolutionDetails ?? r.ResolutionDetails))
                throw new BadRequestException("Resolution details are required to resolve a report.");

            var from = r.Status;
            var now = DateTime.UtcNow;
            r.Status = to;
            r.UpdatedAt = now;
            if (!string.IsNullOrWhiteSpace(req.ResolutionDetails)) r.ResolutionDetails = req.ResolutionDetails.Trim();
            if (to == ReportStatus.Resolved) r.ResolvedAt = now;
            if (to == ReportStatus.Closed) r.ClosedAt = now;
            if (to is ReportStatus.InProgress or ReportStatus.Open) { r.ResolvedAt = null; r.ClosedAt = null; }
            db.ReportHistory.Add(new ReportHistory { ReportId = id, ChangedByUserId = me.UserId, Action = "StatusChanged", FromStatus = from, ToStatus = to, Note = req.Note?.Trim() });

            // Keep linked maintenance work orders in sync.
            var maintenance = to switch
            {
                ReportStatus.InProgress or ReportStatus.Assigned => MaintenanceStatus.InProgress,
                ReportStatus.Resolved or ReportStatus.Closed => MaintenanceStatus.Completed,
                ReportStatus.Rejected => MaintenanceStatus.Rejected,
                _ => (MaintenanceStatus?)null
            };
            if (maintenance is { } ms)
            {
                var open = ms is MaintenanceStatus.Pending or MaintenanceStatus.InProgress;
                DateTime? completed = ms == MaintenanceStatus.Completed ? now : null;
                await db.BusReports.Where(m => m.ReportId == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.MaintenanceStatus, ms).SetProperty(m => m.Status, open).SetProperty(m => m.CompletedAt, completed), ct);
                await db.TruckReports.Where(m => m.ReportId == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.MaintenanceStatus, ms).SetProperty(m => m.Status, open).SetProperty(m => m.CompletedAt, completed), ct);
            }
            await db.SaveChangesAsync(ct);

            var recipients = new[] { r.CreatedByUserId, r.AssignedToUserId }.Where(x => x is not null && x != me.UserId).Cast<string>();
            await notifications.NotifyAsync(recipients, NotificationType.ReportUpdate, $"Report {to}: {r.Title}",
                $"Status changed from {from} to {to}." + (string.IsNullOrWhiteSpace(req.Note) ? "" : $" {req.Note!.Trim()}"), "/reports/" + id, "Report", id.ToString(), ct,
                NotificationText.Of("reportStatus", ("title", r.Title), ("fromReportStatus", from), ("toReportStatus", to), ("note", req.Note?.Trim())));
            return await GetAsync(id, ct);
        }

        public async Task<ReportDetailDto> CommentAsync(int id, ReportCommentRequest req, CancellationToken ct = default)
        {
            var r = await LoadForWriteAsync(id, ct);
            db.ReportHistory.Add(new ReportHistory { ReportId = id, ChangedByUserId = me.UserId, Action = "Comment", Note = req.Note.Trim() });
            r.UpdatedAt = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            var recipients = new[] { r.CreatedByUserId, r.AssignedToUserId }.Where(x => x is not null && x != me.UserId).Cast<string>();
            await notifications.NotifyAsync(recipients, NotificationType.ReportUpdate, $"New comment: {r.Title}", Trunc(req.Note.Trim(), 300), "/reports/" + id, "Report", id.ToString(), ct,
                NotificationText.Of("reportComment", ("title", r.Title), ("note", Trunc(req.Note.Trim(), 300))));
            return await GetAsync(id, ct);
        }

        public async Task DeleteAsync(int id, CancellationToken ct = default)
        {
            if (!me.IsAdmin) throw new ForbiddenException("Only administrators can delete reports.");
            var r = await db.Reports.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException("Report not found.");
            var stored = await db.Attachments.Where(a => a.ReportId == id).Select(a => a.StoredFileName).ToListAsync(ct);
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            await db.BusReports.Where(m => m.ReportId == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.ReportId, (int?)null), ct);
            await db.TruckReports.Where(m => m.ReportId == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.ReportId, (int?)null), ct);
            db.Reports.Remove(r); // history + attachment rows cascade
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            foreach (var f in stored) files.TryDelete(f);
        }

        public async Task<ReportStatsDto> StatsAsync(int? companyId, CancellationToken ct = default)
        {
            var query = db.Reports.AsNoTracking().AsQueryable();
            if (me.IsManager)
            {
                var scope = me.ScopeCompany(companyId);
                if (scope.HasValue) query = query.Where(r => r.CompanyId == scope);
            }
            else
            {
                var uid = me.UserId;
                query = query.Where(r => r.CreatedByUserId == uid || r.AssignedToUserId == uid);
            }
            var byStatus = await query.GroupBy(r => r.Status).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct);
            var byType = await query.GroupBy(r => r.Type).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct);
            var byPriority = await query.GroupBy(r => r.Priority).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct);
            var resolved = await query.Where(r => r.ResolvedAt != null).Select(r => new { r.CreatedAt, r.ResolvedAt }).ToListAsync(ct);
            int C(ReportStatus s) => byStatus.FirstOrDefault(x => x.Key == s)?.Count ?? 0;
            return new ReportStatsDto(
                byStatus.Sum(x => x.Count),
                C(ReportStatus.Open) + C(ReportStatus.UnderReview) + C(ReportStatus.Assigned),
                C(ReportStatus.InProgress), C(ReportStatus.Resolved), C(ReportStatus.Closed),
                byStatus.ToDictionary(x => x.Key.ToString(), x => x.Count),
                byType.ToDictionary(x => x.Key.ToString(), x => x.Count),
                byPriority.ToDictionary(x => x.Key.ToString(), x => x.Count),
                resolved.Count == 0 ? null : Math.Round(resolved.Average(x => (x.ResolvedAt!.Value - x.CreatedAt).TotalHours), 1));
        }

        public async Task<AttachmentDto> AddAttachmentAsync(int id, IFormFile file, CancellationToken ct = default)
        {
            var r = await LoadForWriteAsync(id, ct);
            if (r.Status == ReportStatus.Closed) throw new BadRequestException("Closed reports cannot receive attachments.");
            if (await db.Attachments.CountAsync(a => a.ReportId == id, ct) >= uploads.Value.MaxFilesPerReport)
                throw new BadRequestException($"A report can have at most {uploads.Value.MaxFilesPerReport} attachments.");
            var (stored, contentType) = await files.SaveAsync(file, ct);
            var original = Path.GetFileName(file.FileName);
            if (original.Length > 255) original = original[^255..];
            var a = new Attachment { ReportId = id, OriginalFileName = original, StoredFileName = stored, ContentType = contentType, SizeBytes = file.Length, UploadedByUserId = me.UserId };
            db.Attachments.Add(a);
            db.ReportHistory.Add(new ReportHistory { ReportId = id, ChangedByUserId = me.UserId, Action = "AttachmentAdded", Note = original });
            try { await db.SaveChangesAsync(ct); }
            catch { files.TryDelete(stored); throw; }
            var name = await db.Users.Where(u => u.Id == me.UserId).Select(u => u.FullName).FirstAsync(ct);
            return new AttachmentDto(a.Id, a.OriginalFileName, a.ContentType, a.SizeBytes, name, a.CreatedAt);
        }

        public async Task<(Stream Stream, string ContentType, string FileName)> OpenAttachmentAsync(int id, int attachmentId, CancellationToken ct = default)
        {
            await LoadForWriteAsync(id, ct); // access check
            var a = await db.Attachments.AsNoTracking().FirstOrDefaultAsync(x => x.Id == attachmentId && x.ReportId == id, ct) ?? throw new NotFoundException("Attachment not found.");
            return (files.OpenRead(a.StoredFileName), a.ContentType, a.OriginalFileName);
        }

        public async Task DeleteAttachmentAsync(int id, int attachmentId, CancellationToken ct = default)
        {
            var r = await LoadForWriteAsync(id, ct);
            var a = await db.Attachments.FirstOrDefaultAsync(x => x.Id == attachmentId && x.ReportId == id, ct) ?? throw new NotFoundException("Attachment not found.");
            if (a.UploadedByUserId != me.UserId && !IsManagerOf(r)) throw new ForbiddenException();
            db.Attachments.Remove(a);
            db.ReportHistory.Add(new ReportHistory { ReportId = id, ChangedByUserId = me.UserId, Action = "AttachmentRemoved", Note = a.OriginalFileName });
            await db.SaveChangesAsync(ct);
            files.TryDelete(a.StoredFileName);
        }

        private static string Trunc(string s, int max) => s.Length <= max ? s : s[..max];
        private static string Join(string a, string? b) => string.IsNullOrWhiteSpace(b) ? a : $"{a} {b.Trim()}";
    }

    public interface IMaintenanceService
    {
        Task<PagedResult<MaintenanceDto>> ListAsync(VehicleType type, MaintenanceQuery q, CancellationToken ct = default);
        Task<MaintenanceDto> GetAsync(VehicleType type, int id, CancellationToken ct = default);
        Task<MaintenanceDto> CreateAsync(VehicleType type, MaintenanceRequest req, CancellationToken ct = default);
        Task<MaintenanceDto> UpdateAsync(VehicleType type, int id, MaintenanceUpdateRequest req, CancellationToken ct = default);
        Task DeleteAsync(VehicleType type, int id, CancellationToken ct = default);
    }

    /// <summary>Maintenance work orders (existing BusReports / TruckReports tables).</summary>
    public sealed class MaintenanceService(AppDbContext db, ICurrentUser me, INotificationService notifications) : IMaintenanceService
    {
        private static readonly Expression<Func<BusMaintenanceRequest, MaintenanceDto>> BusDto = m => new MaintenanceDto(
            m.Id, VehicleType.Bus, m.BusId, m.bus!.PlateNumber, m.bus.CompanyId, m.IssueDescription, m.RequestDate, m.MaintenanceStatus, m.Priority,
            m.ResolutionNotes, m.CompletedAt, m.ReportId, m.createdBy != null ? m.createdBy.FullName : null);

        private static readonly Expression<Func<TruckMaintenanceRequest, MaintenanceDto>> TruckDto = m => new MaintenanceDto(
            m.Id, VehicleType.Truck, m.TruckId, m.truck!.PlateNumber, m.truck.CompanyId, m.IssueDescription, m.RequestDate, m.MaintenanceStatus, m.Priority,
            m.ResolutionNotes, m.CompletedAt, m.ReportId, m.createdBy != null ? m.createdBy.FullName : null);

        private IQueryable<BusMaintenanceRequest> VisibleBus()
        {
            var q = db.BusReports.AsNoTracking().AsQueryable();
            if (me.IsAdmin) return q;
            if (me.IsSupervisor) return q.Where(m => m.bus!.CompanyId == me.CompanyId);
            if (me.BusDriverId is { } d) return q.Where(m => m.bus!.busDrivers!.Any(x => x.Id == d));
            throw new ForbiddenException();
        }

        private IQueryable<TruckMaintenanceRequest> VisibleTruck()
        {
            var q = db.TruckReports.AsNoTracking().AsQueryable();
            if (me.IsAdmin) return q;
            if (me.IsSupervisor) return q.Where(m => m.truck!.CompanyId == me.CompanyId);
            if (me.TruckDriverId is { } d) return q.Where(m => m.truck!.truckDrivers!.Any(x => x.Id == d));
            throw new ForbiddenException();
        }

        public async Task<PagedResult<MaintenanceDto>> ListAsync(VehicleType type, MaintenanceQuery q, CancellationToken ct = default)
        {
            if (type == VehicleType.Bus)
            {
                var query = VisibleBus();
                if (q.CompanyId.HasValue) query = query.Where(m => m.bus!.CompanyId == q.CompanyId);
                if (q.VehicleId.HasValue) query = query.Where(m => m.BusId == q.VehicleId);
                if (q.Status.HasValue) query = query.Where(m => m.MaintenanceStatus == q.Status);
                if (q.Priority.HasValue) query = query.Where(m => m.Priority == q.Priority);
                if (!string.IsNullOrWhiteSpace(q.Search)) query = query.Where(m => (m.IssueDescription != null && m.IssueDescription.Contains(q.Search)) || m.bus!.PlateNumber.Contains(q.Search));
                var sorts = QueryableExtensions.Sorts<BusMaintenanceRequest>(("requestDate", m => m.RequestDate), ("priority", m => m.Priority), ("status", m => m.MaintenanceStatus));
                return await query.ApplySort(q, sorts, "requestDate", true).ToPagedAsync(q, BusDto, ct);
            }
            else
            {
                var query = VisibleTruck();
                if (q.CompanyId.HasValue) query = query.Where(m => m.truck!.CompanyId == q.CompanyId);
                if (q.VehicleId.HasValue) query = query.Where(m => m.TruckId == q.VehicleId);
                if (q.Status.HasValue) query = query.Where(m => m.MaintenanceStatus == q.Status);
                if (q.Priority.HasValue) query = query.Where(m => m.Priority == q.Priority);
                if (!string.IsNullOrWhiteSpace(q.Search)) query = query.Where(m => (m.IssueDescription != null && m.IssueDescription.Contains(q.Search)) || m.truck!.PlateNumber.Contains(q.Search));
                var sorts = QueryableExtensions.Sorts<TruckMaintenanceRequest>(("requestDate", m => m.RequestDate), ("priority", m => m.Priority), ("status", m => m.MaintenanceStatus));
                return await query.ApplySort(q, sorts, "requestDate", true).ToPagedAsync(q, TruckDto, ct);
            }
        }

        public async Task<MaintenanceDto> GetAsync(VehicleType type, int id, CancellationToken ct = default)
        {
            var dto = type == VehicleType.Bus
                ? await VisibleBus().Where(m => m.Id == id).Select(BusDto).FirstOrDefaultAsync(ct)
                : await VisibleTruck().Where(m => m.Id == id).Select(TruckDto).FirstOrDefaultAsync(ct);
            return dto ?? throw new NotFoundException("Maintenance request not found.");
        }

        public async Task<MaintenanceDto> CreateAsync(VehicleType type, MaintenanceRequest req, CancellationToken ct = default)
        {
            int id, companyId;
            string plate;
            if (type == VehicleType.Bus)
            {
                var bus = await db.Buses.Where(b => b.Id == req.VehicleId).Select(b => new { b.CompanyId, b.PlateNumber, Drivers = b.busDrivers!.Select(d => d.Id).ToList() }).FirstOrDefaultAsync(ct)
                    ?? throw new BadRequestException("Bus not found.");
                if (!me.IsManager && !bus.Drivers.Contains(me.BusDriverId ?? -1)) throw new ForbiddenException("You can only request maintenance for buses assigned to you.");
                me.EnsureCompany(bus.CompanyId);
                var m = new BusMaintenanceRequest { BusId = req.VehicleId, IssueDescription = req.IssueDescription.Trim(), Priority = req.Priority, RequestDate = DateTime.UtcNow, CreatedByUserId = me.UserId };
                db.BusReports.Add(m);
                await db.SaveChangesAsync(ct);
                (id, companyId, plate) = (m.Id, bus.CompanyId, bus.PlateNumber);
            }
            else
            {
                var truck = await db.Trucks.Where(b => b.Id == req.VehicleId).Select(b => new { b.CompanyId, b.PlateNumber, Drivers = b.truckDrivers!.Select(d => d.Id).ToList() }).FirstOrDefaultAsync(ct)
                    ?? throw new BadRequestException("Truck not found.");
                if (!me.IsManager && !truck.Drivers.Contains(me.TruckDriverId ?? -1)) throw new ForbiddenException("You can only request maintenance for trucks assigned to you.");
                me.EnsureCompany(truck.CompanyId);
                var m = new TruckMaintenanceRequest { TruckId = req.VehicleId, IssueDescription = req.IssueDescription.Trim(), Priority = req.Priority, RequestDate = DateTime.UtcNow, CreatedByUserId = me.UserId };
                db.TruckReports.Add(m);
                await db.SaveChangesAsync(ct);
                (id, companyId, plate) = (m.Id, truck.CompanyId, truck.PlateNumber);
            }
            await notifications.NotifyManagersAsync(companyId, NotificationType.Vehicle, $"Maintenance requested: {plate}", req.IssueDescription.Trim(),
                $"/maintenance/{type.ToString().ToLowerInvariant()}/{id}", type + "Maintenance", id.ToString(), me.UserId, ct,
                NotificationText.Of("maintenanceRequested", ("plate", plate), ("note", req.IssueDescription.Trim())));
            return await GetAsync(type, id, ct);
        }

        public async Task<MaintenanceDto> UpdateAsync(VehicleType type, int id, MaintenanceUpdateRequest req, CancellationToken ct = default)
        {
            if (!me.IsManager) throw new ForbiddenException();
            var now = DateTime.UtcNow;
            var open = req.Status is MaintenanceStatus.Pending or MaintenanceStatus.InProgress;
            if (type == VehicleType.Bus)
            {
                var m = await db.BusReports.Include(x => x.bus).FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException("Maintenance request not found.");
                me.EnsureCompany(m.bus!.CompanyId);
                m.IssueDescription = req.IssueDescription.Trim(); m.Priority = req.Priority; m.MaintenanceStatus = req.Status; m.Status = open;
                m.ResolutionNotes = req.ResolutionNotes?.Trim(); m.CompletedAt = req.Status == MaintenanceStatus.Completed ? (m.CompletedAt ?? now) : null;
            }
            else
            {
                var m = await db.TruckReports.Include(x => x.truck).FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException("Maintenance request not found.");
                me.EnsureCompany(m.truck!.CompanyId);
                m.IssueDescription = req.IssueDescription.Trim(); m.Priority = req.Priority; m.MaintenanceStatus = req.Status; m.Status = open;
                m.ResolutionNotes = req.ResolutionNotes?.Trim(); m.CompletedAt = req.Status == MaintenanceStatus.Completed ? (m.CompletedAt ?? now) : null;
            }
            await db.SaveChangesAsync(ct);
            return await GetAsync(type, id, ct);
        }

        public async Task DeleteAsync(VehicleType type, int id, CancellationToken ct = default)
        {
            if (!me.IsManager) throw new ForbiddenException();
            if (type == VehicleType.Bus)
            {
                var m = await db.BusReports.Include(x => x.bus).FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException("Maintenance request not found.");
                me.EnsureCompany(m.bus!.CompanyId);
                db.BusReports.Remove(m);
            }
            else
            {
                var m = await db.TruckReports.Include(x => x.truck).FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException("Maintenance request not found.");
                me.EnsureCompany(m.truck!.CompanyId);
                db.TruckReports.Remove(m);
            }
            await db.SaveChangesAsync(ct);
        }
    }
}
