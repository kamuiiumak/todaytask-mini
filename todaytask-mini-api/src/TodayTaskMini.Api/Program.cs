using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Data;
using TodayTaskMini.Api.Middleware;
using TodayTaskMini.Api.Options;
using TodayTaskMini.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.Configure<AppUserOptions>(
    builder.Configuration.GetSection(AppUserOptions.SectionName));
builder.Services.Configure<TaskRulesOptions>(
    builder.Configuration.GetSection(TaskRulesOptions.SectionName));

builder.Services.AddSingleton<IDateTimeProvider, SystemDateTimeProvider>();
builder.Services.AddScoped<IProjectService, ProjectService>();
builder.Services.AddScoped<ICategoryService, CategoryService>();
builder.Services.AddScoped<ITaskService, TaskService>();

builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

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
            .AllowAnyMethod();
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
        "Server=localhost,1433;Database=TodayTaskMini;User Id=sa;Password=DesignTimeOnly!;TrustServerCertificate=True;";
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
                var userOptions = scope.ServiceProvider.GetRequiredService<IOptions<AppUserOptions>>().Value;
                await DbSeeder.SeedAsync(db, clock, userOptions);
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
