using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Hubs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Models.Messaging;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace Eva_Transport_API.Services
{
    /// <summary>
    /// Translation template of a notification: the app renders "notif.{Key}.title/message" in the reader's language
    /// with these values. The English title/message are still stored as the fallback.
    /// </summary>
    public sealed record NotificationText(string Key, IReadOnlyDictionary<string, string?> Args)
    {
        public static NotificationText Of(string key, params (string Name, object? Value)[] args) =>
            new(key, args.ToDictionary(a => a.Name, a => a.Value switch
            {
                null => null,
                DateTime d => d.ToString("O"),
                _ => Convert.ToString(a.Value, System.Globalization.CultureInfo.InvariantCulture),
            }));
    }

    public interface INotificationService
    {
        Task NotifyAsync(IEnumerable<string> userIds, NotificationType type, string title, string message,
            string? link = null, string? entityType = null, string? entityId = null, CancellationToken ct = default, NotificationText? text = null);
        Task NotifyManagersAsync(int companyId, NotificationType type, string title, string message,
            string? link = null, string? entityType = null, string? entityId = null, string? excludeUserId = null, CancellationToken ct = default, NotificationText? text = null);
        Task<PagedResult<NotificationDto>> ListAsync(NotificationQuery q, CancellationToken ct = default);
        Task<int> UnreadCountAsync(CancellationToken ct = default);
        Task MarkReadAsync(long id, CancellationToken ct = default);
        Task<int> MarkAllReadAsync(CancellationToken ct = default);
        Task DeleteAsync(long id, CancellationToken ct = default);
        Task<int> BroadcastAsync(BroadcastRequest req, CancellationToken ct = default);
    }

    public sealed class NotificationService(AppDbContext db, ICurrentUser me, IRealtime realtime) : INotificationService
    {
        public async Task NotifyAsync(IEnumerable<string> userIds, NotificationType type, string title, string message,
            string? link = null, string? entityType = null, string? entityId = null, CancellationToken ct = default, NotificationText? text = null)
        {
            var args = text is null ? null : JsonSerializer.Serialize(text.Args);
            var ids = userIds.Where(id => !string.IsNullOrEmpty(id)).Distinct().ToList();
            if (ids.Count == 0) return;
            var items = ids.Select(id => new Notification
            {
                UserId = id, Type = type, Title = Trim(title, 150), Message = Trim(message, 1000),
                Link = link, EntityType = entityType, EntityId = entityId,
                TextKey = text?.Key, TextArgs = args is { Length: <= 2000 } ? args : null,
            }).ToList();
            db.Notifications.AddRange(items);
            await db.SaveChangesAsync(ct);
            foreach (var n in items)
                await realtime.ToUsersAsync([n.UserId], "notification", ToDto(n));
        }

        public async Task NotifyManagersAsync(int companyId, NotificationType type, string title, string message,
            string? link = null, string? entityType = null, string? entityId = null, string? excludeUserId = null, CancellationToken ct = default, NotificationText? text = null)
        {
            var ids = await ManagerIds(db, companyId, ct);
            await NotifyAsync(ids.Where(i => i != excludeUserId), type, title, message, link, entityType, entityId, ct, text);
        }

        /// <summary>Active admins plus active supervisors of the company.</summary>
        public static async Task<List<string>> ManagerIds(AppDbContext db, int companyId, CancellationToken ct)
        {
            var q = from u in db.Users
                    join ur in db.UserRoles on u.Id equals ur.UserId
                    join r in db.Roles on ur.RoleId equals r.Id
                    where u.IsActive && (r.Name == Roles.Admin || (r.Name == Roles.Supervisor && u.CompanyId == companyId))
                    select u.Id;
            return await q.Distinct().ToListAsync(ct);
        }

        public async Task<PagedResult<NotificationDto>> ListAsync(NotificationQuery q, CancellationToken ct = default)
        {
            var query = db.Notifications.AsNoTracking().Where(n => n.UserId == me.UserId);
            if (q.UnreadOnly == true) query = query.Where(n => !n.IsRead);
            if (!string.IsNullOrWhiteSpace(q.Search)) query = query.Where(n => n.Title.Contains(q.Search) || n.Message.Contains(q.Search));
            return await query.OrderByDescending(n => n.CreatedAt).ThenByDescending(n => n.Id)
                .ToPagedAsync(q, n => new NotificationDto(n.Id, n.Type, n.Title, n.Message, n.Link, n.EntityType, n.EntityId, n.IsRead, n.CreatedAt, n.ReadAt, n.TextKey, ParseArgs(n.TextArgs)), ct);
        }

        public Task<int> UnreadCountAsync(CancellationToken ct = default)
            => db.Notifications.CountAsync(n => n.UserId == me.UserId && !n.IsRead, ct);

        public async Task MarkReadAsync(long id, CancellationToken ct = default)
        {
            var n = await db.Notifications.FirstOrDefaultAsync(x => x.Id == id && x.UserId == me.UserId, ct) ?? throw new NotFoundException();
            if (n.IsRead) return;
            n.IsRead = true;
            n.ReadAt = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
        }

        public Task<int> MarkAllReadAsync(CancellationToken ct = default)
        {
            var now = DateTime.UtcNow;
            return db.Notifications.Where(n => n.UserId == me.UserId && !n.IsRead)
                .ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true).SetProperty(n => n.ReadAt, now), ct);
        }

        public async Task DeleteAsync(long id, CancellationToken ct = default)
        {
            var deleted = await db.Notifications.Where(n => n.Id == id && n.UserId == me.UserId).ExecuteDeleteAsync(ct);
            if (deleted == 0) throw new NotFoundException();
        }

        public async Task<int> BroadcastAsync(BroadcastRequest req, CancellationToken ct = default)
        {
            var companyId = me.ScopeCompany(req.CompanyId);
            if (req.Role is not null && !Roles.All.Contains(req.Role)) throw new BadRequestException("Unknown role.");
            var users = db.Users.Where(u => u.IsActive && u.Id != me.UserId);
            if (companyId.HasValue) users = users.Where(u => u.CompanyId == companyId);
            if (req.Role is not null)
                users = from u in users
                        join ur in db.UserRoles on u.Id equals ur.UserId
                        join r in db.Roles on ur.RoleId equals r.Id
                        where r.Name == req.Role
                        select u;
            var ids = await users.Select(u => u.Id).Distinct().ToListAsync(ct);
            await NotifyAsync(ids, NotificationType.System, req.Title, req.Message, ct: ct);
            return ids.Count;
        }

        public static NotificationDto ToDto(Notification n) => new(n.Id, n.Type, n.Title, n.Message, n.Link, n.EntityType, n.EntityId, n.IsRead, n.CreatedAt, n.ReadAt,
            n.TextKey, ParseArgs(n.TextArgs));

        /// <summary>Template values stored as JSON (evaluated in memory after the query).</summary>
        public static IReadOnlyDictionary<string, string?>? ParseArgs(string? json)
        {
            if (string.IsNullOrEmpty(json)) return null;
            try { return JsonSerializer.Deserialize<Dictionary<string, string?>>(json); } catch (JsonException) { return null; }
        }

        private static string Trim(string s, int max) => s.Length <= max ? s : s[..max];
    }
}
