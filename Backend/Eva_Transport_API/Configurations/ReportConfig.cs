using Eva_Transport_API.Models.Reports;
using Eva_Transport_API.Models.Tracking;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Eva_Transport_API.Configurations
{
    public class ReportConfig : IEntityTypeConfiguration<Report>
    {
        public void Configure(EntityTypeBuilder<Report> builder)
        {
            builder.ToTable("Reports");
            builder.HasKey(r => r.Id);
            builder.Property(r => r.Type).HasConversion<string>().HasMaxLength(30);
            builder.Property(r => r.Status).HasConversion<string>().HasMaxLength(20);
            builder.Property(r => r.Priority).HasConversion<string>().HasMaxLength(20);
            builder.Property(r => r.Title).IsRequired().HasMaxLength(150);
            builder.Property(r => r.Description).IsRequired().HasMaxLength(4000);
            builder.Property(r => r.ResolutionDetails).HasMaxLength(4000);
            builder.Property(r => r.CreatedAt).HasDefaultValueSql("SYSUTCDATETIME()");

            builder.HasIndex(r => new { r.CompanyId, r.Status, r.CreatedAt });
            builder.HasIndex(r => r.Type);

            // All NO ACTION: vehicles/trips/companies are removed by services that clean up reports first.
            builder.HasOne(r => r.company).WithMany().HasForeignKey(r => r.CompanyId).OnDelete(DeleteBehavior.NoAction);
            builder.HasOne(r => r.bus).WithMany().HasForeignKey(r => r.BusId).OnDelete(DeleteBehavior.NoAction);
            builder.HasOne(r => r.truck).WithMany().HasForeignKey(r => r.TruckId).OnDelete(DeleteBehavior.NoAction);
            builder.HasOne(r => r.busTrip).WithMany().HasForeignKey(r => r.BusTripId).OnDelete(DeleteBehavior.NoAction);
            builder.HasOne(r => r.truckTrip).WithMany().HasForeignKey(r => r.TruckTripId).OnDelete(DeleteBehavior.NoAction);
            builder.HasOne(r => r.createdBy).WithMany().HasForeignKey(r => r.CreatedByUserId).OnDelete(DeleteBehavior.NoAction);
            builder.HasOne(r => r.assignedTo).WithMany().HasForeignKey(r => r.AssignedToUserId).OnDelete(DeleteBehavior.NoAction);
        }
    }

    public class ReportHistoryConfig : IEntityTypeConfiguration<ReportHistory>
    {
        public void Configure(EntityTypeBuilder<ReportHistory> builder)
        {
            builder.ToTable("ReportHistory");
            builder.HasKey(h => h.Id);
            builder.Property(h => h.Action).IsRequired().HasMaxLength(50);
            builder.Property(h => h.FromStatus).HasConversion<string>().HasMaxLength(20);
            builder.Property(h => h.ToStatus).HasConversion<string>().HasMaxLength(20);
            builder.Property(h => h.Note).HasMaxLength(2000);
            builder.HasIndex(h => h.ReportId);
            builder.HasOne(h => h.report).WithMany(r => r.history).HasForeignKey(h => h.ReportId).OnDelete(DeleteBehavior.Cascade);
            builder.HasOne(h => h.changedBy).WithMany().HasForeignKey(h => h.ChangedByUserId).OnDelete(DeleteBehavior.NoAction);
        }
    }

    public class AttachmentConfig : IEntityTypeConfiguration<Attachment>
    {
        public void Configure(EntityTypeBuilder<Attachment> builder)
        {
            builder.ToTable("Attachments");
            builder.HasKey(a => a.Id);
            builder.Property(a => a.OriginalFileName).IsRequired().HasMaxLength(255);
            builder.Property(a => a.StoredFileName).IsRequired().HasMaxLength(100);
            builder.Property(a => a.ContentType).IsRequired().HasMaxLength(100);
            builder.HasIndex(a => a.StoredFileName).IsUnique();
            builder.HasOne(a => a.report).WithMany(r => r.attachments).HasForeignKey(a => a.ReportId).OnDelete(DeleteBehavior.Cascade);
            builder.HasOne(a => a.uploadedBy).WithMany().HasForeignKey(a => a.UploadedByUserId).OnDelete(DeleteBehavior.NoAction);
        }
    }

    public class VehicleLocationConfig : IEntityTypeConfiguration<VehicleLocation>
    {
        public void Configure(EntityTypeBuilder<VehicleLocation> builder)
        {
            builder.ToTable("VehicleLocations");
            builder.HasKey(l => l.Id);
            builder.Property(l => l.VehicleType).HasConversion<string>().HasMaxLength(10);
            builder.HasIndex(l => new { l.BusId, l.RecordedAt });
            builder.HasIndex(l => new { l.TruckId, l.RecordedAt });
            builder.HasIndex(l => l.BusTripId);
            builder.HasIndex(l => l.TruckTripId);
            builder.ToTable(t => t.HasCheckConstraint("CK_VehicleLocations_Coordinates",
                "[Latitude] BETWEEN -90 AND 90 AND [Longitude] BETWEEN -180 AND 180"));

            builder.HasOne(l => l.bus).WithMany().HasForeignKey(l => l.BusId).OnDelete(DeleteBehavior.Cascade);
            builder.HasOne(l => l.truck).WithMany().HasForeignKey(l => l.TruckId).OnDelete(DeleteBehavior.Cascade);
            // Trip FKs are NO ACTION (a second cascade path from Buses/Trucks would be rejected by SQL Server).
            builder.HasOne(l => l.busTrip).WithMany().HasForeignKey(l => l.BusTripId).OnDelete(DeleteBehavior.NoAction);
            builder.HasOne(l => l.truckTrip).WithMany().HasForeignKey(l => l.TruckTripId).OnDelete(DeleteBehavior.NoAction);
            builder.HasOne(l => l.reportedBy).WithMany().HasForeignKey(l => l.ReportedByUserId).OnDelete(DeleteBehavior.NoAction);
        }
    }
}
