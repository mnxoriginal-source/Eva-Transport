using Eva_Transport_API.Models.Messaging;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Eva_Transport_API.Configurations
{
    public class ConversationConfig : IEntityTypeConfiguration<Conversation>
    {
        public void Configure(EntityTypeBuilder<Conversation> builder)
        {
            builder.ToTable("Conversations");
            builder.HasKey(c => c.Id);
            builder.Property(c => c.Title).HasMaxLength(150);
            builder.HasIndex(c => c.CompanyId);
            builder.HasIndex(c => c.LastMessageAt);
            builder.HasOne(c => c.company).WithMany().HasForeignKey(c => c.CompanyId).OnDelete(DeleteBehavior.NoAction);
            builder.HasOne(c => c.createdBy).WithMany().HasForeignKey(c => c.CreatedByUserId).OnDelete(DeleteBehavior.NoAction);
        }
    }

    public class ConversationParticipantConfig : IEntityTypeConfiguration<ConversationParticipant>
    {
        public void Configure(EntityTypeBuilder<ConversationParticipant> builder)
        {
            builder.ToTable("ConversationParticipants");
            builder.HasKey(p => new { p.ConversationId, p.UserId });
            builder.HasIndex(p => p.UserId);
            builder.HasOne(p => p.conversation).WithMany(c => c.participants).HasForeignKey(p => p.ConversationId).OnDelete(DeleteBehavior.Cascade);
            builder.HasOne(p => p.user).WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
        }
    }

    public class MessageConfig : IEntityTypeConfiguration<Message>
    {
        public void Configure(EntityTypeBuilder<Message> builder)
        {
            builder.ToTable("Messages");
            builder.HasKey(m => m.Id);
            builder.Property(m => m.Content).IsRequired().HasMaxLength(2000);
            builder.HasIndex(m => new { m.ConversationId, m.SentAt });
            builder.HasOne(m => m.conversation).WithMany(c => c.messages).HasForeignKey(m => m.ConversationId).OnDelete(DeleteBehavior.Cascade);
            builder.HasOne(m => m.sender).WithMany().HasForeignKey(m => m.SenderUserId).OnDelete(DeleteBehavior.NoAction);
        }
    }

    public class NotificationConfig : IEntityTypeConfiguration<Notification>
    {
        public void Configure(EntityTypeBuilder<Notification> builder)
        {
            builder.ToTable("Notifications");
            builder.HasKey(n => n.Id);
            builder.Property(n => n.Type).HasConversion<string>().HasMaxLength(30);
            builder.Property(n => n.Title).IsRequired().HasMaxLength(150);
            builder.Property(n => n.Message).IsRequired().HasMaxLength(1000);
            builder.Property(n => n.Link).HasMaxLength(300);
            builder.Property(n => n.EntityType).HasMaxLength(50);
            builder.Property(n => n.EntityId).HasMaxLength(50);
            builder.Property(n => n.TextKey).HasMaxLength(60);
            builder.Property(n => n.TextArgs).HasMaxLength(2000);
            builder.HasIndex(n => new { n.UserId, n.IsRead, n.CreatedAt });
            builder.HasOne(n => n.user).WithMany().HasForeignKey(n => n.UserId).OnDelete(DeleteBehavior.Cascade);
        }
    }
}
