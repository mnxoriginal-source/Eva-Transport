using Eva_Transport_API.Data;
using Eva_Transport_API.DTOs;
using Eva_Transport_API.Hubs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Models.Messaging;
using Microsoft.EntityFrameworkCore;

namespace Eva_Transport_API.Services
{
    public interface IMessagingService
    {
        Task<IReadOnlyList<ConversationDto>> ListAsync(CancellationToken ct = default);
        Task<ConversationDto> GetAsync(int id, CancellationToken ct = default);
        Task<ConversationDto> CreateAsync(CreateConversationRequest req, CancellationToken ct = default);
        Task<IReadOnlyList<MessageDto>> MessagesAsync(int conversationId, MessageQuery q, CancellationToken ct = default);
        Task<MessageDto> SendAsync(int conversationId, SendMessageRequest req, CancellationToken ct = default);
        Task MarkReadAsync(int conversationId, CancellationToken ct = default);
        Task<int> UnreadTotalAsync(CancellationToken ct = default);
    }

    public sealed class MessagingService(AppDbContext db, ICurrentUser me, IRealtime realtime, INotificationService notifications) : IMessagingService
    {
        private async Task<List<ConversationDto>> ProjectAsync(IQueryable<Conversation> q, CancellationToken ct)
        {
            var uid = me.UserId;
            var rows = await q.Select(c => new
            {
                c.Id, c.Title, c.IsGroup, c.CompanyId, c.CreatedAt, c.LastMessageAt,
                Participants = c.participants.Select(p => new
                {
                    p.UserId, p.user!.FullName, p.LastReadAt,
                    Role = (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id where ur.UserId == p.UserId select r.Name).FirstOrDefault()
                }).ToList(),
                Last = c.messages.OrderByDescending(m => m.Id).Select(m => new MessageDto(m.Id, m.ConversationId, m.SenderUserId, m.sender!.FullName, m.Content, m.SentAt)).FirstOrDefault(),
                MyRead = c.participants.Where(p => p.UserId == uid).Select(p => p.LastReadAt).FirstOrDefault()
            }).ToListAsync(ct);

            var ids = rows.Select(r => r.Id).ToList();
            var unread = await db.Messages.Where(m => ids.Contains(m.ConversationId) && m.SenderUserId != uid
                    && m.SentAt > (db.ConversationParticipants.Where(p => p.ConversationId == m.ConversationId && p.UserId == uid).Select(p => p.LastReadAt).FirstOrDefault() ?? DateTime.MinValue))
                .GroupBy(m => m.ConversationId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);

            return rows.Select(r => new ConversationDto(r.Id, r.Title, r.IsGroup, r.CompanyId, r.CreatedAt, r.LastMessageAt,
                r.Participants.Select(p => new ParticipantDto(p.UserId, p.FullName, p.Role ?? "", p.LastReadAt)).ToList(),
                r.Last, unread.GetValueOrDefault(r.Id))).ToList();
        }

        private IQueryable<Conversation> Mine() { var uid = me.UserId; return db.Conversations.AsNoTracking().Where(c => c.participants.Any(p => p.UserId == uid)); }

        public async Task<IReadOnlyList<ConversationDto>> ListAsync(CancellationToken ct = default)
            => await ProjectAsync(Mine().OrderByDescending(c => c.LastMessageAt ?? c.CreatedAt).Take(200), ct);

        public async Task<ConversationDto> GetAsync(int id, CancellationToken ct = default)
            => (await ProjectAsync(Mine().Where(c => c.Id == id), ct)).FirstOrDefault() ?? throw new NotFoundException("Conversation not found.");

        public async Task<ConversationDto> CreateAsync(CreateConversationRequest req, CancellationToken ct = default)
        {
            var uid = me.UserId;
            var others = req.ParticipantUserIds.Where(x => x != uid).Distinct().ToList();
            if (others.Count == 0) throw new BadRequestException("Select at least one other participant.");

            var people = await (from u in db.Users
                                where others.Contains(u.Id)
                                let role = (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id where ur.UserId == u.Id select r.Name).FirstOrDefault()
                                select new { u.Id, u.IsActive, u.EmailConfirmed, u.CompanyId, Role = role }).ToListAsync(ct);
            if (people.Count != others.Count || people.Any(p => !p.IsActive || !p.EmailConfirmed))
                throw new BadRequestException("One or more participants were not found or are not active.");

            // Company isolation: every non-admin participant (including the caller) must share one company.
            var companies = people.Where(p => p.Role != Roles.Admin).Select(p => p.CompanyId)
                .Concat(me.IsAdmin ? [] : [me.CompanyId]).Distinct().ToList();
            if (companies.Count > 1) throw new ForbiddenException("Conversations cannot include users from different companies.");
            var companyId = companies.SingleOrDefault();

            var isGroup = others.Count > 1;
            if (!isGroup)
            {
                var other = others[0];
                var existing = await db.Conversations.Where(c => !c.IsGroup && c.participants.Count == 2
                        && c.participants.Any(p => p.UserId == uid) && c.participants.Any(p => p.UserId == other))
                    .Select(c => (int?)c.Id).FirstOrDefaultAsync(ct);
                if (existing is { } existingId)
                {
                    if (!string.IsNullOrWhiteSpace(req.Message)) await SendAsync(existingId, new SendMessageRequest { Content = req.Message }, ct);
                    return await GetAsync(existingId, ct);
                }
            }

            var conv = new Conversation { CompanyId = companyId, Title = isGroup ? req.Title?.Trim() : null, IsGroup = isGroup, CreatedByUserId = uid };
            conv.participants.Add(new ConversationParticipant { UserId = uid, LastReadAt = DateTime.UtcNow });
            foreach (var o in others) conv.participants.Add(new ConversationParticipant { UserId = o });
            db.Conversations.Add(conv);
            await db.SaveChangesAsync(ct);
            if (!string.IsNullOrWhiteSpace(req.Message)) await SendAsync(conv.Id, new SendMessageRequest { Content = req.Message }, ct);
            return await GetAsync(conv.Id, ct);
        }

        private async Task<List<string>> ParticipantIdsAsync(int conversationId, CancellationToken ct)
        {
            var ids = await db.ConversationParticipants.Where(p => p.ConversationId == conversationId).Select(p => p.UserId).ToListAsync(ct);
            if (!ids.Contains(me.UserId)) throw new NotFoundException("Conversation not found.");
            return ids;
        }

        public async Task<IReadOnlyList<MessageDto>> MessagesAsync(int conversationId, MessageQuery q, CancellationToken ct = default)
        {
            await ParticipantIdsAsync(conversationId, ct);
            var query = db.Messages.AsNoTracking().Where(m => m.ConversationId == conversationId);
            if (q.BeforeId.HasValue) query = query.Where(m => m.Id < q.BeforeId);
            var items = await query.OrderByDescending(m => m.Id).Take(q.Take)
                .Select(m => new MessageDto(m.Id, m.ConversationId, m.SenderUserId, m.sender!.FullName, m.Content, m.SentAt)).ToListAsync(ct);
            items.Reverse(); // chronological
            return items;
        }

        public async Task<MessageDto> SendAsync(int conversationId, SendMessageRequest req, CancellationToken ct = default)
        {
            var content = (req.Content ?? string.Empty).Trim();
            if (content.Length is 0 or > 2000) throw new BadRequestException("Messages must be between 1 and 2000 characters.");
            var participants = await ParticipantIdsAsync(conversationId, ct);
            var senderActive = await db.Users.AnyAsync(u => u.Id == me.UserId && u.IsActive, ct);
            if (!senderActive) throw new ForbiddenException();

            var now = DateTime.UtcNow;
            var msg = new Message { ConversationId = conversationId, SenderUserId = me.UserId, Content = content, SentAt = now };
            db.Messages.Add(msg);
            await db.SaveChangesAsync(ct);
            await db.Conversations.Where(c => c.Id == conversationId).ExecuteUpdateAsync(s => s.SetProperty(c => c.LastMessageAt, now), ct);
            await db.ConversationParticipants.Where(p => p.ConversationId == conversationId && p.UserId == me.UserId)
                .ExecuteUpdateAsync(s => s.SetProperty(p => p.LastReadAt, now), ct);

            var senderName = await db.Users.Where(u => u.Id == me.UserId).Select(u => u.FullName).FirstAsync(ct);
            var dto = new MessageDto(msg.Id, conversationId, me.UserId, senderName, content, now);
            await realtime.ToUsersAsync(participants, "message", dto);

            // One unread "new message" notification per conversation per recipient (avoids flooding).
            var key = conversationId.ToString();
            var recipients = participants.Where(p => p != me.UserId).ToList();
            var alreadyNotified = await db.Notifications.Where(n => recipients.Contains(n.UserId) && !n.IsRead && n.EntityType == "Conversation" && n.EntityId == key)
                .Select(n => n.UserId).ToListAsync(ct);
            var preview = content.Length > 120 ? content[..120] + "…" : content;
            await notifications.NotifyAsync(recipients.Except(alreadyNotified), NotificationType.Message, $"New message from {senderName}", preview,
                "/messages/" + conversationId, "Conversation", key, ct, NotificationText.Of("messageNew", ("sender", senderName), ("note", preview)));
            return dto;
        }

        public async Task MarkReadAsync(int conversationId, CancellationToken ct = default)
        {
            var participants = await ParticipantIdsAsync(conversationId, ct);
            var now = DateTime.UtcNow;
            await db.ConversationParticipants.Where(p => p.ConversationId == conversationId && p.UserId == me.UserId)
                .ExecuteUpdateAsync(s => s.SetProperty(p => p.LastReadAt, now), ct);
            var key = conversationId.ToString();
            await db.Notifications.Where(n => n.UserId == me.UserId && !n.IsRead && n.EntityType == "Conversation" && n.EntityId == key)
                .ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true).SetProperty(n => n.ReadAt, now), ct);
            await realtime.ToUsersAsync(participants, "conversationRead", new { conversationId, userId = me.UserId, readAt = now });
        }

        public Task<int> UnreadTotalAsync(CancellationToken ct = default)
        {
            var uid = me.UserId;
            return db.Messages.CountAsync(m => m.SenderUserId != uid && db.ConversationParticipants.Any(p => p.ConversationId == m.ConversationId && p.UserId == uid
                && (p.LastReadAt == null || m.SentAt > p.LastReadAt)), ct);
        }
    }
}
