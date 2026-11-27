using Eva_Transport_API.Models.AboutTruck;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Eva_Transport_API.Configurations
{
    public class TruckConfig : IEntityTypeConfiguration<Truck>
    {
        public void Configure(EntityTypeBuilder<Truck> builder)
        {
            builder.HasKey(t => t.Id);
            builder.ToTable("Trucks");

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

            builder.HasMany(b => b.truckDrivers)
                .WithMany(d => d.trucks)
                .UsingEntity<Dictionary<string, object>>(
                    "TruckTruckDriver",
                    r => r.HasOne<TruckDriver>().WithMany().HasForeignKey("truckDriversId").OnDelete(DeleteBehavior.Cascade),
                    l => l.HasOne<Truck>().WithMany().HasForeignKey("trucksId").OnDelete(DeleteBehavior.Cascade),
                    j =>
                    {
                        j.ToTable("TruckTruckDriver");
                        j.HasKey("truckDriversId", "trucksId");
                    });

            builder.HasMany(b => b.reports)
                .WithOne(r => r.truck)
                .HasForeignKey(r => r.TruckId)
                .IsRequired()
                .OnDelete(DeleteBehavior.Cascade);

            builder.HasMany(b => b.trucktrips)
                .WithOne(t => t.truck)
                .HasForeignKey(t => t.TruckId)
                .IsRequired()
                .OnDelete(DeleteBehavior.Cascade);

            #endregion
        }
    }
}
