using System.ComponentModel.DataAnnotations;
using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;

namespace Eva_Transport_API.Infrastructure
{
    /// <summary>Common query-string parameters for list endpoints.</summary>
    public class PagedQuery
    {
        [Range(1, int.MaxValue)]
        public int Page { get; set; } = 1;

        [Range(1, 100)]
        public int PageSize { get; set; } = 20;

        [StringLength(100)]
        public string? Search { get; set; }

        [StringLength(50)]
        public string? SortBy { get; set; }

        /// <summary>"asc" or "desc".</summary>
        [RegularExpression("^(?i)(asc|desc)$")]
        public string? SortDir { get; set; }

        public bool Descending => string.Equals(SortDir, "desc", StringComparison.OrdinalIgnoreCase);
    }

    public record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount)
    {
        public int TotalPages => PageSize == 0 ? 0 : (int)Math.Ceiling(TotalCount / (double)PageSize);
    }

    public static class QueryableExtensions
    {
        /// <summary>Applies a whitelisted sort. Unknown keys fall back to <paramref name="defaultKey"/>.</summary>
        public static IQueryable<T> ApplySort<T>(this IQueryable<T> query, PagedQuery q,
            IReadOnlyDictionary<string, Expression<Func<T, object?>>> sorts, string defaultKey, bool defaultDescending = false)
        {
            var key = q.SortBy is not null && sorts.ContainsKey(q.SortBy) ? q.SortBy : defaultKey;
            var desc = q.SortBy is null ? defaultDescending : q.Descending;
            var expr = sorts[key];
            return desc ? query.OrderByDescending(expr) : query.OrderBy(expr);
        }

        public static async Task<PagedResult<TOut>> ToPagedAsync<T, TOut>(this IQueryable<T> query, PagedQuery q,
            Expression<Func<T, TOut>> selector, CancellationToken ct = default)
        {
            var total = await query.CountAsync(ct);
            var items = await query.Skip((q.Page - 1) * q.PageSize).Take(q.PageSize).Select(selector).ToListAsync(ct);
            return new PagedResult<TOut>(items, q.Page, q.PageSize, total);
        }

        public static Dictionary<string, Expression<Func<T, object?>>> Sorts<T>(params (string Key, Expression<Func<T, object?>> Expr)[] entries)
            => entries.ToDictionary(e => e.Key, e => e.Expr, StringComparer.OrdinalIgnoreCase);
    }
}
