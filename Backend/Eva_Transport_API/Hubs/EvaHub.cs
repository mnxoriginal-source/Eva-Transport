using Eva_Transport_API.DTOs;
using Eva_Transport_API.Infrastructure;
using Eva_Transport_API.Models;
using Eva_Transport_API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace Eva_Transport_API.Hubs
{
    /// <summary>
    /// Single real-time hub (/hubs/eva). Server → client events:
    /// "message" (MessageDto), "conversationRead" ({conversationId,userId,readAt}),
    /// "notification" (NotificationDto), "location" (VehicleLocationDto).
    /// Users are addressed by their user id; managers additionally join a company tracking group.
    /// </summary>
    [Authorize]
    public sealed class EvaHub(IMessagingService messaging, PrincipalOverride principal, ILogger<EvaHub> logger) : Hub
    {
        public const string Path = "/hubs/eva";
        public static string TrackingGroup(int companyId) => $"tracking:company:{companyId}";
        public const string AdminTrackingGroup = "tracking:admins";

        public override async Task OnConnectedAsync()
        {
            var user = Context.User!;
            if (user.IsInRole(Roles.Admin))
                await Groups.AddToGroupAsync(Context.ConnectionId, AdminTrackingGroup);
            else if (user.IsInRole(Roles.Supervisor) && int.TryParse(user.FindFirst(EvaClaims.CompanyId)?.Value, out var companyId))
                await Groups.AddToGroupAsync(Context.ConnectionId, TrackingGroup(companyId));
            await base.OnConnectedAsync();
        }

        public override Task OnDisconnectedAsync(Exception? exception)
        {
            if (exception is not null) logger.LogDebug(exception, "Hub connection closed with error");
            return base.OnDisconnectedAsync(exception);
        }

        /// <summary>Sends a message; it is persisted first, then broadcast to all participants.</summary>
        public Task<MessageDto> SendMessage(int conversationId, string content)
        {
            principal.Principal = Context.User;
            return messaging.SendAsync(conversationId, new SendMessageRequest { Content = content });
        }

        public Task MarkConversationRead(int conversationId)
        {
            principal.Principal = Context.User;
            return messaging.MarkReadAsync(conversationId);
        }
    }

    public interface IRealtime
    {
        Task ToUsersAsync(IEnumerable<string> userIds, string method, object payload);
        Task ToTrackingAsync(int companyId, IEnumerable<string> extraUserIds, object payload);
    }

    public sealed class SignalRRealtime(IHubContext<EvaHub> hub, ILogger<SignalRRealtime> logger) : IRealtime
    {
        public async Task ToUsersAsync(IEnumerable<string> userIds, string method, object payload)
        {
            var ids = userIds.Distinct().ToList();
            if (ids.Count == 0) return;
            try { await hub.Clients.Users(ids).SendAsync(method, payload); }
            catch (Exception ex) { logger.LogWarning(ex, "Real-time push '{Method}' failed (data is persisted).", method); }
        }

        public async Task ToTrackingAsync(int companyId, IEnumerable<string> extraUserIds, object payload)
        {
            try
            {
                await hub.Clients.Groups(EvaHub.TrackingGroup(companyId), EvaHub.AdminTrackingGroup).SendAsync("location", payload);
                var ids = extraUserIds.Distinct().ToList();
                if (ids.Count > 0) await hub.Clients.Users(ids).SendAsync("location", payload);
            }
            catch (Exception ex) { logger.LogWarning(ex, "Real-time location push failed (data is persisted)."); }
        }
    }
}
