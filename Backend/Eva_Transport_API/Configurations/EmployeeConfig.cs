using Eva_Transport_API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Eva_Transport_API.Configurations
{
    public class EmployeeConfig : IEntityTypeConfiguration<Employee>
    {
        public void Configure(EntityTypeBuilder<Employee> builder)
        {
            builder.HasKey(b => b.Id);
            builder.ToTable("Employees");

            #region Properties

            builder.Property(b => b.Name)
                .IsRequired()
                .HasMaxLength(100);
            builder.Property(b => b.PickupLocation)
                .IsRequired()
                ; // nvarchar(max) kept as in the existing schema (no narrowing)
            builder.Property(b => b.Phone)
                .IsRequired()
                .HasMaxLength(20);
            builder.Property(b => b.Email).HasMaxLength(256);
            builder.Property(b => b.Department).HasMaxLength(100);
            builder.Property(b => b.IsActive).IsRequired().HasDefaultValue(true);

            builder.HasIndex(b => b.Name);

            #endregion

            // Company relationship: see CompanyConfig. Bus trips: see BusTripConfig.
        }
    }
}
