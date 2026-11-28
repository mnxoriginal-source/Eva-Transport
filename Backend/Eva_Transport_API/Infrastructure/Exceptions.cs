using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Eva_Transport_API.Infrastructure
{
    /// <summary>Base class for expected business errors that map to an HTTP status code.</summary>
    public abstract class AppException(string message, int statusCode) : Exception(message)
    {
        public int StatusCode { get; } = statusCode;

        /// <summary>Extra ProblemDetails members (e.g. "errors" for field errors, "code" for UI flows).</summary>
        public virtual IDictionary<string, object?>? Extensions => null;
    }

    /// <summary>A business-rule error that belongs to one input field (e.g. duplicate email). Rendered like a validation error.</summary>
    public sealed class FieldException(string field, string message, int statusCode = StatusCodes.Status400BadRequest) : AppException(message, statusCode)
    {
        public string Field { get; } = field;
        public override IDictionary<string, object?>? Extensions => new Dictionary<string, object?>
        {
            ["errors"] = new Dictionary<string, string[]> { [Field] = [Message] }
        };
    }

    /// <summary>The chosen vehicle already has a driver (or the driver already has a vehicle). The UI asks to confirm a move.</summary>
    public sealed class VehicleAssignedException(string assignedTo, string message) : AppException(message, StatusCodes.Status409Conflict)
    {
        public override IDictionary<string, object?>? Extensions => new Dictionary<string, object?>
        {
            ["code"] = "vehicle_assigned",
            ["assignedTo"] = assignedTo
        };
    }

    /// <summary>The user still has the administrator's password and must replace it before using anything else.</summary>
    public sealed class PasswordChangeRequiredException() : AppException("Choose your own password before continuing.", StatusCodes.Status403Forbidden)
    {
        public override IDictionary<string, object?>? Extensions => new Dictionary<string, object?> { ["code"] = "password_change_required" };
    }

    public sealed class NotFoundException(string message = "The requested resource was not found.") : AppException(message, StatusCodes.Status404NotFound);
    public sealed class ForbiddenException(string message = "You are not allowed to perform this action.") : AppException(message, StatusCodes.Status403Forbidden);
    public sealed class BadRequestException(string message) : AppException(message, StatusCodes.Status400BadRequest);
    public sealed class ConflictException(string message) : AppException(message, StatusCodes.Status409Conflict);
    public sealed class UnauthorizedException(string message = "Invalid credentials.") : AppException(message, StatusCodes.Status401Unauthorized);

    /// <summary>Converts every unhandled exception into an RFC 7807 ProblemDetails response without leaking internals.</summary>
    public sealed class GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger, IProblemDetailsService problemDetails, IHostEnvironment env) : IExceptionHandler
    {
        public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
        {
            int status;
            IDictionary<string, object?>? extensions = null;
            string title;
            string detail;

            switch (exception)
            {
                case AppException app:
                    extensions = app.Extensions;
                    status = app.StatusCode;
                    title = ReasonPhrase(status);
                    detail = app.Message;
                    break;
                case DbUpdateException { InnerException: SqlException sql } when sql.Number is 2601 or 2627:
                    status = StatusCodes.Status409Conflict;
                    title = "Conflict";
                    detail = "A record with the same unique value already exists.";
                    break;
                case DbUpdateException { InnerException: SqlException sql } when sql.Number == 547:
                    status = StatusCodes.Status409Conflict;
                    title = "Conflict";
                    detail = "The operation conflicts with related records.";
                    break;
                case BadHttpRequestException bad:
                    status = bad.StatusCode;
                    title = ReasonPhrase(status);
                    detail = bad.Message;
                    break;
                case OperationCanceledException when httpContext.RequestAborted.IsCancellationRequested:
                    return true;
                default:
                    status = StatusCodes.Status500InternalServerError;
                    title = "Server error";
                    detail = env.IsDevelopment() ? exception.Message : "An unexpected error occurred.";
                    logger.LogError(exception, "Unhandled exception for {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
                    break;
            }

            if (status < 500)
                logger.LogInformation("Request {Method} {Path} failed with {Status}: {Detail}", httpContext.Request.Method, httpContext.Request.Path, status, detail);

            httpContext.Response.StatusCode = status;
            return await problemDetails.TryWriteAsync(new ProblemDetailsContext
            {
                HttpContext = httpContext,
                Exception = exception,
                ProblemDetails = WithExtensions(new ProblemDetails { Status = status, Title = title, Detail = detail }, extensions)
            });
        }

        private static ProblemDetails WithExtensions(ProblemDetails pd, IDictionary<string, object?>? extensions)
        {
            if (extensions is not null)
                foreach (var (k, v) in extensions) pd.Extensions[k] = v;
            return pd;
        }

        private static string ReasonPhrase(int status) => status switch
        {
            400 => "Bad request",
            401 => "Unauthorized",
            403 => "Forbidden",
            404 => "Not found",
            409 => "Conflict",
            413 => "Payload too large",
            _ => "Error"
        };
    }
}
