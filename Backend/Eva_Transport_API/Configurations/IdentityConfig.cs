using Eva_Transport_API.Models.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Eva_Transport_API.Configurations
{
    public class ApplicationUserConfig : IEntityTypeConfiguration<ApplicationUser>
    {
        public void Configure(EntityTypeBuilder<ApplicationUser> builder)
        {
            builder.Property(u => u.FullName).IsRequired().HasMaxLength(150);
            builder.Property(u => u.IsActive).IsRequired().HasDefaultValue(true);
            builder.Property(u => u.CreatedAt).HasDefaultValueSql("SYSUTCDATETIME()");

            // A business record can be linked to at most one account.
            builder.HasIndex(u => u.EmployeeId).IsUnique().HasFilter("[EmployeeId] IS NOT NULL");
            builder.HasIndex(u => u.BusDriverId).IsUnique().HasFilter("[BusDriverId] IS NOT NULL");
            builder.HasIndex(u => u.TruckDriverId).IsUnique().HasFilter("[TruckDriverId] IS NOT NULL");

            builder.HasOne(u => u.employee).WithMany().HasForeignKey(u => u.EmployeeId).OnDelete(DeleteBehavior.NoAction);
            builder.HasOne(u => u.busDriver).WithMany().HasForeignKey(u => u.BusDriverId).OnDelete(DeleteBehavior.NoAction);
            builder.HasOne(u => u.truckDriver).WithMany().HasForeignKey(u => u.TruckDriverId).OnDelete(DeleteBehavior.NoAction);
        }
    }

    public class RefreshTokenConfig : IEntityTypeConfiguration<RefreshToken>
    {
        public void Configure(EntityTypeBuilder<RefreshToken> builder)
        {
            builder.ToTable("RefreshTokens");
            builder.HasKey(t => t.Id);
            builder.Property(t => t.TokenHash).IsRequired().HasMaxLength(128);
            builder.Property(t => t.ReplacedByTokenHash).HasMaxLength(128);
            builder.Property(t => t.RevokedReason).HasMaxLength(100);
            builder.Property(t => t.CreatedByIp).HasMaxLength(64);
            builder.Ignore(t => t.IsActive);
            builder.HasIndex(t => t.TokenHash).IsUnique();
            builder.HasOne(t => t.user).WithMany(u => u.refreshTokens).HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Cascade);
        }
    }

    public class AccountInvitationConfig : IEntityTypeConfiguration<AccountInvitation>
    {
        public void Configure(EntityTypeBuilder<AccountInvitation> builder)
        {
            builder.ToTable("AccountInvitations");
            builder.HasKey(i => i.Id);
            builder.Property(i => i.TokenHash).IsRequired().HasMaxLength(128);
            builder.HasIndex(i => i.TokenHash).IsUnique();
            builder.HasOne(i => i.user).WithMany().HasForeignKey(i => i.UserId).OnDelete(DeleteBehavior.Cascade);
            builder.HasOne(i => i.createdBy).WithMany().HasForeignKey(i => i.CreatedByUserId).OnDelete(DeleteBehavior.NoAction);
        }
    }
}
