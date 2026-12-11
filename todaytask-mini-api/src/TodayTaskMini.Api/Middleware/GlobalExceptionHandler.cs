using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using TodayTaskMini.Api.Common;

namespace TodayTaskMini.Api.Middleware;

/// <summary>
/// Converts application exceptions into localized Thai RFC 9457 ProblemDetails responses
/// without leaking internal stack traces on 500 errors (A5).
/// </summary>
public sealed class GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        ProblemDetails problemDetails = exception switch
        {
            ValidationProblemException validationEx => new ValidationProblemDetails(
                validationEx.Errors.ToDictionary(kvp => kvp.Key, kvp => kvp.Value))
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "ข้อมูลไม่ถูกต้อง",
                Detail = validationEx.Message,
                Instance = httpContext.Request.Path
            },

            NotFoundProblemException notFoundEx => new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "ไม่พบข้อมูล",
                Detail = notFoundEx.Message,
                Instance = httpContext.Request.Path
            },

            ConflictProblemException conflictEx when conflictEx.Errors is not null =>
                new ValidationProblemDetails(
                    conflictEx.Errors.ToDictionary(kvp => kvp.Key, kvp => kvp.Value))
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "ข้อมูลขัดแย้งกับเงื่อนไขระบบ",
                    Detail = conflictEx.Message,
                    Instance = httpContext.Request.Path
                },

            ConflictProblemException conflictEx => new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "ข้อมูลขัดแย้งกับเงื่อนไขระบบ",
                Detail = conflictEx.Message,
                Instance = httpContext.Request.Path
            },

            UnauthorizedProblemException unauthorizedEx => new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = "ไม่ได้รับอนุญาต",
                Detail = unauthorizedEx.Message,
                Instance = httpContext.Request.Path
            },

            ForbiddenProblemException forbiddenEx => new ProblemDetails
            {
                Status = StatusCodes.Status403Forbidden,
                Title = "ไม่มีสิทธิ์เข้าถึง",
                Detail = forbiddenEx.Message,
                Instance = httpContext.Request.Path
            },

            _ => BuildInternalServerError(httpContext, exception)
        };

        httpContext.Response.StatusCode = problemDetails.Status ?? StatusCodes.Status500InternalServerError;
        httpContext.Response.ContentType = "application/problem+json";

        await httpContext.Response.WriteAsJsonAsync(problemDetails, cancellationToken);
        return true;
    }

    private ProblemDetails BuildInternalServerError(HttpContext httpContext, Exception exception)
    {
        logger.LogError(
            exception,
            "Unhandled exception while processing {Method} {Path}",
            httpContext.Request.Method,
            httpContext.Request.Path);

        return new ProblemDetails
        {
            Status = StatusCodes.Status500InternalServerError,
            Title = "เกิดข้อผิดพลาดภายในระบบ",
            Detail = "ไม่สามารถดำเนินการได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง",
            Instance = httpContext.Request.Path
        };
    }
}
