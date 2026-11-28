using Eva_Transport_API.Models;

namespace Eva_Transport_API.DTOs
{
    public record DailyTripStat(DateOnly Date, int Scheduled, int Completed, int OnTime);

    public record ManagerDashboardDto(
        int TotalEmployees, int ActiveEmployees, int ActiveBuses, int TotalBuses, int ActiveTrucks, int TotalTrucks,
        int BusDrivers, int TruckDrivers, int OpenReports, int OpenMaintenance, int TripsToday, int TripsInProgress,
        int TotalUsers, int Companies, double? OnTimeRatePercent, double? AverageTripMinutes,
        IReadOnlyList<DailyTripStat> Last7Days, int VehiclesReportingLocation);

    public record BusDriverDashboardDto(DriverDto? Driver, IReadOnlyList<VehicleDto> Buses, BusTripDto? CurrentTrip,
        IReadOnlyList<BusTripDto> UpcomingTrips, IReadOnlyList<BusTripDto> RecentTrips);

    public record TruckDriverDashboardDto(DriverDto? Driver, IReadOnlyList<VehicleDto> Trucks, TruckTripDto? CurrentTrip,
        IReadOnlyList<TruckTripDto> TodayTrips, IReadOnlyList<TruckTripDto> UpcomingTrips, int CompletedToday, double? PlannedDistanceKmToday);

    public record EmployeeTransportDto(BusTripDto Trip, PickupStatus PickupStatus, VehicleMapDto? BusLocation);

    public record EmployeeDashboardDto(EmployeeDto? Employee, EmployeeTransportDto? NextTrip, IReadOnlyList<BusTripDto> UpcomingTrips, int UnreadNotifications);

    public record SystemStatusDto(string EmailProvider, bool EmailConfigured, string GeocodingProvider, bool SetupEnabled, string Environment, DateTime ServerTimeUtc,
        string DatabaseName, bool IsDevDatabase);

    /// <summary>What every signed-in user may know about the database: only whether it holds test data.</summary>
    public record DatabaseInfoDto(bool IsDevDatabase);
}
