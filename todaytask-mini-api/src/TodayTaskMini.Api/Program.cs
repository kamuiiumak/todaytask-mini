using System.Globalization;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Data;
using TodayTaskMini.Api.Middleware;
using TodayTaskMini.Api.Options;
using TodayTaskMini.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.Configure<TaskRulesOptions>(
    builder.Configuration.GetSection(TaskRulesOptions.SectionName));

var jwtSection = builder.Configuration.GetSection(JwtOptions.SectionName);
var jwtOptions = jwtSection.Get<JwtOptions>() ?? new JwtOptions();

if (string.IsNullOrWhiteSpace(jwtOptions.Key) || jwtOptions.Key.Length < 32)
{
    if (!EF.IsDesignTime)
    {
        throw new InvalidOperationException(
            "Jwt:Key is not configured or shorter than 32 characters. Copy appsettings.Development.example.json to appsettings.Development.json and set Jwt:Key.");
    }

    jwtOptions.Key = "DesignTimeOnlyDummyJwtSecretKeyAtLeast32Chars!!";
}

builder.Services.Configure<JwtOptions>(options =>
{
    options.Key = jwtOptions.Key;
    options.Issuer = jwtOptions.Issuer;
    options.Audience = jwtOptions.Audience;
    options.ExpiresInMinutes = jwtOptions.ExpiresInMinutes;
});

builder.Services.AddHttpContextAccessor();
builder.Services.AddSingleton<IDateTimeProvider, SystemDateTimeProvider>();
builder.Services.AddSingleton<IPasswordHashService, Pbkdf2PasswordHashService>();
builder.Services.AddSingleton<IRsaEncryptionService, RsaEncryptionService>();
builder.Services.AddScoped<ICurrentUserService, HttpContextCurrentUserService>();
builder.Services.AddScoped<IAuthSessionValidator, AuthSessionValidator>();
builder.Services.AddScoped<IJwtTokenService, JwtTokenService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IUserAdminService, UserAdminService>();
builder.Services.AddScoped<ISupportRequestService, SupportRequestService>();
builder.Services.AddScoped<INotificationService, NotificationService>();
builder.Services.AddScoped<IProjectService, ProjectService>();
builder.Services.AddScoped<ICategoryService, CategoryService>();
builder.Services.AddScoped<ITaskService, TaskService>();

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtOptions.Audience,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.Key)),
            ClockSkew = TimeSpan.FromMinutes(1)
        };

        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var authHeader = context.Request.Headers.Authorization.ToString();
                if (string.IsNullOrWhiteSpace(authHeader)
                    && context.Request.Cookies.TryGetValue(
                        AuthCookieDefaults.AccessTokenCookieName,
                        out var cookieToken)
                    && !string.IsNullOrWhiteSpace(cookieToken))
                {
                    context.Token = cookieToken;
                }

                return Task.CompletedTask;
            },
            OnTokenValidated = async context =>
            {
                if (context.Principal is null)
                {
                    context.Fail("กรุณาเข้าสู่ระบบก่อนใช้งาน");
                    return;
                }

                var validator = context.HttpContext.RequestServices
                    .GetRequiredService<IAuthSessionValidator>();
                var result = await validator.ValidateAsync(
                    context.Principal,
                    context.HttpContext.RequestAborted);

                if (!result.IsValid)
                {
                    context.Response.Cookies.Delete(
                        AuthCookieDefaults.AccessTokenCookieName,
                        new CookieOptions
                        {
                            HttpOnly = true,
                            Secure = context.Request.IsHttps,
                            SameSite = SameSiteMode.Lax,
                            Path = "/"
                        });
                    context.HttpContext.Items["AuthFailureDetail"] = result.FailureDetail;
                    context.Fail(result.FailureDetail ?? "กรุณาเข้าสู่ระบบใหม่");
                }
            },
            OnChallenge = async context =>
            {
                context.HandleResponse();
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                context.Response.ContentType = "application/problem+json";

                var detail = context.HttpContext.Items["AuthFailureDetail"] as string
                    ?? "กรุณาเข้าสู่ระบบก่อนใช้งาน";

                var problem = new ProblemDetails
                {
                    Status = StatusCodes.Status401Unauthorized,
                    Title = "ไม่ได้รับอนุญาต",
                    Detail = detail,
                    Instance = context.HttpContext.Request.Path
                };

                await context.Response.WriteAsJsonAsync(problem);
            },
            OnForbidden = async context =>
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                context.Response.ContentType = "application/problem+json";

                var problem = new ProblemDetails
                {
                    Status = StatusCodes.Status403Forbidden,
                    Title = "ไม่มีสิทธิ์เข้าถึง",
                    Detail = "คุณไม่มีสิทธิ์ดำเนินการในส่วนนี้ (สำหรับผู้ดูแลระบบเท่านั้น)",
                    Instance = context.HttpContext.Request.Path
                };

                await context.Response.WriteAsJsonAsync(problem);
            }
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    options.OnRejected = async (context, ct) =>
    {
        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
        {
            context.HttpContext.Response.Headers.RetryAfter =
                Math.Ceiling(retryAfter.TotalSeconds).ToString(CultureInfo.InvariantCulture);
        }

        context.HttpContext.Response.ContentType = "application/problem+json";

        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status429TooManyRequests,
            Title = "ส่งคำขอถี่เกินไป",
            Detail = "คุณส่งคำขอเกินจำนวนที่กำหนด กรุณารอสักครู่แล้วลองใหม่อีกครั้ง",
            Instance = context.HttpContext.Request.Path
        };

        await context.HttpContext.Response.WriteAsJsonAsync(problem, ct);
    };

    options.AddPolicy(RateLimitPolicyNames.AuthLogin, httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            }));

    options.AddPolicy(RateLimitPolicyNames.AuthRegister, httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            }));

    options.AddPolicy(RateLimitPolicyNames.SupportRequestCreate, httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            }));
});

builder.Services.AddControllers()
    .ConfigureApiBehaviorOptions(options =>
    {
        options.InvalidModelStateResponseFactory = context =>
        {
            var errors = context.ModelState
                .Where(kvp => kvp.Value?.Errors.Count > 0)
                .ToDictionary(
                    kvp => ToCamelCaseKey(kvp.Key),
                    _ => new[] { "รูปแบบข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง" });

            var problem = new ValidationProblemDetails(errors)
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "ข้อมูลไม่ถูกต้อง",
                Detail = "กรุณาตรวจสอบรูปแบบข้อมูลที่ส่งมา",
                Instance = context.HttpContext.Request.Path
            };

            return new BadRequestObjectResult(problem)
            {
                ContentTypes = { "application/problem+json" }
            };
        };
    });

builder.Services.AddOpenApi();

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
    {
        policy.WithOrigins("http://localhost:4200")
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString))
{
    if (!EF.IsDesignTime)
    {
        throw new InvalidOperationException(
            "ConnectionStrings:DefaultConnection is not configured. Copy appsettings.Development.example.json to appsettings.Development.json and set your SA password.");
    }

    connectionString =
        "Server=localhost,1433;Database=TodayTask_Mini;User Id=sa;Password=DesignTimeOnly!;TrustServerCertificate=True;";
}

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(connectionString));

var app = builder.Build();

app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "TodayTask Mini API v1");
    });
}
else
{
    app.UseHttpsRedirection();
}

app.UseCors("Frontend");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

if (app.Environment.IsDevelopment() && !EF.IsDesignTime)
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();

    try
    {
        if (await db.Database.CanConnectAsync())
        {
            var pendingMigrations = await db.Database.GetPendingMigrationsAsync();
            if (!pendingMigrations.Any())
            {
                var clock = scope.ServiceProvider.GetRequiredService<IDateTimeProvider>();
                await DbSeeder.SeedAsync(db, clock);
            }
        }
    }
    catch (Exception ex)
    {
        logger.LogWarning(ex, "Skipping automatic development seeding on startup.");
    }
}

await app.RunAsync();

static string ToCamelCaseKey(string key)
{
    if (string.IsNullOrEmpty(key))
    {
        return key;
    }

    var trimmed = key.StartsWith("$.", StringComparison.Ordinal) ? key[2..] : key;
    if (string.IsNullOrEmpty(trimmed))
    {
        return "body";
    }

    return char.ToLowerInvariant(trimmed[0]) + trimmed[1..];
}
