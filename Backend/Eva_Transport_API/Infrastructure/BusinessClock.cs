using Microsoft.Extensions.Options;

namespace Eva_Transport_API.Infrastructure
{
    /// <summary>
    /// Business calendar for "today" / daily statistics. Timestamps are stored in UTC, but a business day
    /// runs from local midnight to local midnight in <see cref="AppOptions.TimeZone"/> (default Africa/Cairo,
    /// including Egypt's daylight-saving time).
    /// </summary>
    public sealed class BusinessClock
    {
        private readonly TimeProvider _time;

        public BusinessClock(IOptions<AppOptions> options, TimeProvider time)
        {
            _time = time;
            Zone = Resolve(options.Value.TimeZone);
        }

        public TimeZoneInfo Zone { get; }

        public DateTime UtcNow => _time.GetUtcNow().UtcDateTime;

        /// <summary>UTC window [start, end) of the local business day that is <paramref name="offsetDays"/> away from today.</summary>
        public (DateTime StartUtc, DateTime EndUtc) Day(int offsetDays = 0) => DayWindow(UtcNow, Zone, offsetDays);

        /// <summary>Local calendar date of a UTC instant.</summary>
        public DateOnly LocalDate(DateTime utc) => DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(AsUtc(utc), Zone));

        public static (DateTime StartUtc, DateTime EndUtc) DayWindow(DateTime utcNow, TimeZoneInfo zone, int offsetDays = 0)
        {
            var localDate = TimeZoneInfo.ConvertTimeFromUtc(AsUtc(utcNow), zone).Date.AddDays(offsetDays);
            var start = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(localDate, DateTimeKind.Unspecified), zone);
            var end = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(localDate.AddDays(1), DateTimeKind.Unspecified), zone);
            return (DateTime.SpecifyKind(start, DateTimeKind.Utc), DateTime.SpecifyKind(end, DateTimeKind.Utc));
        }

        public static TimeZoneInfo Resolve(string? id)
        {
            if (string.IsNullOrWhiteSpace(id)) return TimeZoneInfo.Utc;
            try { return TimeZoneInfo.FindSystemTimeZoneById(id); }
            catch (TimeZoneNotFoundException) { throw new InvalidOperationException($"App:TimeZone '{id}' is not a known time zone on this server."); }
        }

        private static DateTime AsUtc(DateTime d) => d.Kind == DateTimeKind.Utc ? d : DateTime.SpecifyKind(d, DateTimeKind.Utc);
    }
}
