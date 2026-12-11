namespace TodayTaskMini.Api.Common;

/// <summary>
/// Maps to HTTP 400 ProblemDetails with field-level Thai validation errors.
/// </summary>
public sealed class ValidationProblemException : Exception
{
    public IReadOnlyDictionary<string, string[]> Errors { get; }

    public ValidationProblemException(string detail, IDictionary<string, string[]> errors)
        : base(detail)
    {
        Errors = new Dictionary<string, string[]>(errors, StringComparer.OrdinalIgnoreCase);
    }

    public ValidationProblemException(string field, string message, string? detail = null)
        : this(detail ?? message, new Dictionary<string, string[]> { [field] = [message] })
    {
    }
}

/// <summary>
/// Maps to HTTP 404 ProblemDetails when a resource is missing or soft-deleted.
/// </summary>
public sealed class NotFoundProblemException : Exception
{
    public NotFoundProblemException(string detail) : base(detail)
    {
    }
}

/// <summary>
/// Maps to HTTP 409 ProblemDetails when an operation violates state/uniqueness/referential rules.
/// </summary>
public sealed class ConflictProblemException : Exception
{
    public IReadOnlyDictionary<string, string[]>? Errors { get; }

    public ConflictProblemException(string detail) : base(detail)
    {
    }

    public ConflictProblemException(string field, string message, string? detail = null)
        : base(detail ?? message)
    {
        Errors = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase)
        {
            [field] = [message]
        };
    }
}

/// <summary>
/// Maps to HTTP 401 ProblemDetails when authentication fails or a valid JWT is missing.
/// </summary>
public sealed class UnauthorizedProblemException : Exception
{
    public UnauthorizedProblemException(string detail) : base(detail)
    {
    }
}

/// <summary>
/// Maps to HTTP 403 ProblemDetails when the authenticated user lacks required role permissions.
/// </summary>
public sealed class ForbiddenProblemException : Exception
{
    public ForbiddenProblemException(string detail) : base(detail)
    {
    }
}
