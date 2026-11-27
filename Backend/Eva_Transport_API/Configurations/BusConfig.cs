using Eva_Transport_API.Models.AboutBus;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Eva_Transport_API.Configurations
{
    public class BusConfig : IEntityTypeConfiguration<Bus>
    {
        public void Configure(EntityTypeBuilder<Bus> builder)
        {
            builder.HasKey(b => b.Id);
            builder.ToTable("Buses");

            #region Properties

            builder.Property(b => b.PlateNumber)
                .IsRequired()
                .HasMaxLength(100);
            builder.Property(b => b.Capacity)
                .IsRequired();
            builder.Property(b => b.Status)
                .IsRequired()
                .HasDefaultValue(true);
            builder.Property(b => b.Model).HasMaxLength(100);

            builder.HasIndex(b => b.PlateNumber).IsUnique();

            #endregion

            #region Relationships

            // Drivers (existing BusBusDriver join table and column names are preserved)
            builder.HasMany(b => b.busDrivers)
                .WithMany(d => d.buses)
                .UsingEntity<Dictionary<string, object>>(
                    "BusBusDriver",
                    r => r.HasOne<BusDriver>().WithMany().HasForeignKey("busDriversId").OnDelete(DeleteBehavior.Cascade),
                    l => l.HasOne<Bus>().WithMany().HasForeignKey("busesId").OnDelete(DeleteBehavior.Cascade),
                    j =>
                    {
                        j.ToTable("BusBusDriver");
                        j.HasKey("busDriversId", "busesId");
                    });

            // Maintenance requests
            builder.HasMany(b => b.reports)
                .WithOne(r => r.bus)
                .HasForeignKey(r => r.BusId)
                .IsRequired()
                .OnDelete(DeleteBehavior.Cascade);

            // Trips
            builder.HasMany(b => b.busTrips)
                .WithOne(t => t.bus)
                .HasForeignKey(t => t.BusId)
                .IsRequired()
                .OnDelete(DeleteBehavior.Cascade);

            #endregion
        }
    }
}
