using Eva_Transport_API.Models;
using Eva_Transport_API.Models.AboutBus;
using Eva_Transport_API.Models.AboutTruck;
using Eva_Transport_API.Models.Identity;
using Eva_Transport_API.Models.Messaging;
using Eva_Transport_API.Models.Reports;
using Eva_Transport_API.Models.Tracking;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Eva_Transport_API.Data
{
    public class AppDbContext : IdentityDbContext<ApplicationUser>
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {
        }

        #region Bus
        //Bus
        public DbSet<Bus> Buses { get; set; }
        public DbSet<BusDriver> BusDrivers { get; set; }
        public DbSet<BusMaintenanceRequest> BusReports { get; set; }
        #endregion
        #region Truck
        //Truck
        public DbSet<Truck> Trucks { get; set; }
        public DbSet<TruckDriver> TruckDrivers { get; set; }
        public DbSet<TruckMaintenanceRequest> TruckReports { get; set; }
        #endregion
        #region Functional
        //Fuctional
        public DbSet<Company> Companies { get; set; }
        public DbSet<Employee> Employees { get; set; }
        public DbSet<BusTrip> BusTrips { get; set; }
        public DbSet<BusTripEmployee> BusTripEmployees { get; set; }
        public DbSet<TruckTrip> TruckTrips { get; set; }
        #endregion
        #region Accounts
        public DbSet<RefreshToken> RefreshTokens { get; set; }
        public DbSet<AccountInvitation> AccountInvitations { get; set; }
        #endregion
        #region Communication
        public DbSet<Conversation> Conversations { get; set; }
        public DbSet<ConversationParticipant> ConversationParticipants { get; set; }
        public DbSet<Message> Messages { get; set; }
        public DbSet<Notification> Notifications { get; set; }
        #endregion
        #region Reports & tracking
        public DbSet<Report> Reports { get; set; }
        public DbSet<ReportHistory> ReportHistory { get; set; }
        public DbSet<Attachment> Attachments { get; set; }
        public DbSet<VehicleLocation> VehicleLocations { get; set; }
        #endregion

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder); // Identity tables
            modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);

            // All timestamps are stored in UTC. SQL Server datetime2 has no kind, so mark values read back as UTC;
            // otherwise they serialise without "Z" and clients would shift them by their local offset.
            var utc = new Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime, DateTime>(
                v => v.Kind == DateTimeKind.Local ? v.ToUniversalTime() : v,
                v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
            var utcNullable = new Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime?, DateTime?>(
                v => v.HasValue && v.Value.Kind == DateTimeKind.Local ? v.Value.ToUniversalTime() : v,
                v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v);
            foreach (var entity in modelBuilder.Model.GetEntityTypes())
                foreach (var property in entity.GetProperties())
                {
                    if (property.ClrType == typeof(DateTime)) property.SetValueConverter(utc);
                    else if (property.ClrType == typeof(DateTime?)) property.SetValueConverter(utcNullable);
                }
        }
    }
}
