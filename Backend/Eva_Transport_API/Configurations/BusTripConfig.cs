using Eva_Transport_API.Models.AboutBus;
using Eva_Transport_API.Models.AboutTruck;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Eva_Transport_API.Configurations
{
    public class BusTripConfig : IEntityTypeConfiguration<BusTrip>
    {
        public void Configure(EntityTypeBuilder<BusTrip> builder)
        {
            builder.HasKey(b => b.Id);
            builder.ToTable("BusTrips");

            #region Properties

            builder.Property(b => b.StartTime)
                .IsRequired();
            builder.Property(b => b.EndTime)
                .IsRequired();
            builder.Property(b => b.TripDate)
               .IsRequired();
            builder.Property(b => b.Status)
                .IsRequired()
                .HasDefaultValue(true);
            builder.Property(b => b.TripStatus).HasConversion<string>().HasMaxLength(20);
            builder.Property(b => b.RouteName).HasMaxLength(100);
            builder.Property(b => b.StartLocationName).HasMaxLength(200);
            builder.Property(b => b.DestinationName).HasMaxLength(200);
            builder.Property(b => b.StatusNote).HasMaxLength(300);
            builder.Property(b => b.CreatedAt).HasDefaultValueSql("SYSUTCDATETIME()");

            builder.HasIndex(b => new { b.BusId, b.StartTime });
            builder.HasIndex(b => b.TripStatus);

            #endregion

            #region Relationships

            // Driver: NO ACTION; the driver service unassigns trips before deleting a driver.
            builder.HasOne(t => t.busDriver)
                .WithMany(d => d.trips)
                .HasForeignKey(t => t.BusDriverId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.NoAction);

            // Employees: explicit join entity mapped to the existing table and columns.
            builder.HasMany(t => t.employees)
                .WithMany(e => e.employeeBusTrips)
                .UsingEntity<BusTripEmployee>(
                    r => r.HasOne(x => x.employee).WithMany(e => e.tripAssignments).HasForeignKey(x => x.EmployeeId).OnDelete(DeleteBehavior.Cascade),
                    l => l.HasOne(x => x.busTrip).WithMany(t => t.tripEmployees).HasForeignKey(x => x.BusTripId).OnDelete(DeleteBehavior.Cascade),
                    j =>
                    {
                        j.ToTable("BusTripEmployee");
                        j.HasKey(x => new { x.BusTripId, x.EmployeeId });
                        j.Property(x => x.BusTripId).HasColumnName("employeeBusTripsId");
                        j.Property(x => x.EmployeeId).HasColumnName("employeesId");
                        j.Property(x => x.PickupStatus).HasConversion<string>().HasMaxLength(20);
                    });

            #endregion
        }
    }

    public class TruckTripConfig : IEntityTypeConfiguration<TruckTrip>
    {
        public void Configure(EntityTypeBuilder<TruckTrip> builder)
        {
            builder.HasKey(b => b.Id);
            builder.ToTable("TruckTrips");

            builder.Property(b => b.StartTime)
                .IsRequired();
            builder.Property(b => b.EndTime)
                .IsRequired();
            builder.Property(b => b.TripDate)
               .IsRequired();
            builder.Property(b => b.Status)
                .IsRequired()
                .HasDefaultValue(true);
            builder.Property(b => b.TripStatus).HasConversion<string>().HasMaxLength(20);
            builder.Property(b => b.CargoDescription).HasMaxLength(500);
            builder.Property(b => b.OriginName).HasMaxLength(200);
            builder.Property(b => b.DestinationName).HasMaxLength(200);
            builder.Property(b => b.StatusNote).HasMaxLength(300);
            builder.Property(b => b.CreatedAt).HasDefaultValueSql("SYSUTCDATETIME()");

            builder.HasIndex(b => new { b.TruckId, b.StartTime });
            builder.HasIndex(b => b.TripStatus);

            builder.HasOne(t => t.truckDriver)
                .WithMany(d => d.trips)
                .HasForeignKey(t => t.TruckDriverId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.NoAction);
        }
    }
}
