using Eva_Transport_API.Models.AboutBus;
using Eva_Transport_API.Models.AboutTruck;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Eva_Transport_API.Configurations
{
    public class BusMaintenanceRequestConfig : IEntityTypeConfiguration<BusMaintenanceRequest>
    {
        public void Configure(EntityTypeBuilder<BusMaintenanceRequest> builder)
        {
            builder.HasKey(b => b.Id);
            builder.ToTable("BusReports");

            builder.Property(b => b.IssueDescription)
                .HasMaxLength(1000);
            builder.Property(b => b.RequestDate)
                .IsRequired();
            builder.Property(b => b.Status)
                .IsRequired()
                .HasDefaultValue(true);
            builder.Property(b => b.MaintenanceStatus).HasConversion<string>().HasMaxLength(20);
            builder.Property(b => b.Priority).HasConversion<string>().HasMaxLength(20);
            builder.Property(b => b.ResolutionNotes).HasMaxLength(1000);

            builder.HasIndex(b => b.MaintenanceStatus);

            builder.HasOne(b => b.report)
                .WithMany()
                .HasForeignKey(b => b.ReportId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.NoAction);

            builder.HasOne(b => b.createdBy)
                .WithMany()
                .HasForeignKey(b => b.CreatedByUserId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.NoAction);
        }
    }

    public class TruckMaintenanceRequestConfig : IEntityTypeConfiguration<TruckMaintenanceRequest>
    {
        public void Configure(EntityTypeBuilder<TruckMaintenanceRequest> builder)
        {
            builder.HasKey(b => b.Id);
            builder.ToTable("TruckReports");

            builder.Property(b => b.IssueDescription)
                .HasMaxLength(1000);
            builder.Property(b => b.RequestDate)
                .IsRequired();
            builder.Property(b => b.Status)
                .IsRequired()
                .HasDefaultValue(true);
            builder.Property(b => b.MaintenanceStatus).HasConversion<string>().HasMaxLength(20);
            builder.Property(b => b.Priority).HasConversion<string>().HasMaxLength(20);
            builder.Property(b => b.ResolutionNotes).HasMaxLength(1000);

            builder.HasIndex(b => b.MaintenanceStatus);

            builder.HasOne(b => b.report)
                .WithMany()
                .HasForeignKey(b => b.ReportId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.NoAction);

            builder.HasOne(b => b.createdBy)
                .WithMany()
                .HasForeignKey(b => b.CreatedByUserId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.NoAction);
        }
    }
}
