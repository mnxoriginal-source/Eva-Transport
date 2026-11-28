using Eva_Transport_API.Models.Identity;

namespace Eva_Transport_API.Models.Messaging
{
    public class Conversation
    {
        public int Id { get; set; }
        /// <summary>Company the conversation belongs to (null = system administrators only).</summary>
        public int? CompanyId { get; set; }
        public Company? company { get; set; }
        public string? Title { get; set; }
        public bool IsGroup { get; set; }
        public string CreatedByUserId { get; set; } = string.Empty;
        public ApplicationUser? createdBy { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? LastMessageAt { get; set; }

        public ICollection<ConversationParticipant> participants { get; set; } = new List<ConversationParticipant>();
        public ICollection<Message> messages { get; set; } = new List<Message>();
    }

    public class ConversationParticipant
    {
        public int ConversationId { get; set; }
        public Conversation? conversation { get; set; }
        public string UserId { get; set; } = string.Empty;
        public ApplicationUser? user { get; set; }
        public DateTime JoinedAt { get; set; } = DateTime.UtcNow;
        public DateTime? LastReadAt { get; set; }
    }

    public class Message
    {
        public long Id { get; set; }
        public int ConversationId { get; set; }
        public Conversation? conversation { get; set; }
        public string SenderUserId { get; set; } = string.Empty;
        public ApplicationUser? sender { get; set; }
        public string Content { get; set; } = string.Empty;
        public DateTime SentAt { get; set; } = DateTime.UtcNow;
    }

    public class Notification
    {
        public long Id { get; set; }
        public string UserId { get; set; } = string.Empty;
        public ApplicationUser? user { get; set; }
        public NotificationType Type { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Message { get; set; } = string.Empty;
        public string? Link { get; set; }
        public string? EntityType { get; set; }
        public string? EntityId { get; set; }
        public bool IsRead { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? ReadAt { get; set; }
        /// <summary>Translation template of Title/Message (the app shows it in the reader's language); null for broadcasts and older rows.</summary>
        public string? TextKey { get; set; }
        /// <summary>JSON object with the template's values (ids, plates, statuses …).</summary>
        public string? TextArgs { get; set; }
    }
}
