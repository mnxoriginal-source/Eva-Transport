using Eva_Transport_API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Eva_Transport_API.Configurations
{
    public class CompanyConfig : IEntityTypeConfiguration<Company>
    {
        public void Configure(EntityTypeBuilder<Company> builder)
        {
            builder.HasKey(c => c.Id);
            builder.ToTable("Companies");

            #region Properties

            builder.Property(c => c.Name)
                .IsRequired()
                .HasMaxLength(100);
            builder.Property(c => c.Address)
                .IsRequired()
                .HasMaxLength(200);
            builder.Property(c => c.Phone)
                .IsRequired()
                .HasMaxLength(20);
            builder.Property(c => c.Email).HasMaxLength(256);
            builder.Property(c => c.IsActive).IsRequired().HasDefaultValue(true);
            builder.Property(c => c.CreatedAt).HasDefaultValueSql("SYSUTCDATETIME()");

            builder.HasIndex(c => c.Name).IsUnique();

            #endregion

            #region Relationships
            // Company -> children are NO ACTION on purpose. Deleting a company is performed by
            // CompanyDeletionService inside a transaction (avoids SQL Server multiple cascade paths).

            builder.HasMany(c => c.buses)
                .WithOne(b => b.company)
                .HasForeignKey(b => b.CompanyId)
                .IsRequired()
                .OnDelete(DeleteBehavior.NoAction);

            builder.HasMany(c => c.trucks)
                .WithOne(t => t.company)
                .HasForeignKey(t => t.CompanyId)
                .IsRequired()
                .OnDelete(DeleteBehavior.NoAction);

            builder.HasMany(c => c.employees)
                .WithOne(e => e.company)
                .HasForeignKey(e => e.CompanyId)
                .IsRequired()
                .OnDelete(DeleteBehavior.NoAction);

            builder.HasMany(c => c.busDrivers)
                .WithOne(d => d.company)
                .HasForeignKey(d => d.CompanyId)
                .IsRequired()
                .OnDelete(DeleteBehavior.NoAction);

            builder.HasMany(c => c.truckDrivers)
                .WithOne(d => d.company)
                .HasForeignKey(d => d.CompanyId)
                .IsRequired()
                .OnDelete(DeleteBehavior.NoAction);

            builder.HasMany(c => c.users)
                .WithOne(u => u.company)
                .HasForeignKey(u => u.CompanyId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.NoAction);

            #endregion
        }
    }
}
