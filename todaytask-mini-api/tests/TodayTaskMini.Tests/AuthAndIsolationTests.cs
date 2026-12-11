using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using TodayTaskMini.Api.Common;
using TodayTaskMini.Api.Controllers;
using TodayTaskMini.Api.Dtos;
using TodayTaskMini.Api.Entities;
using TodayTaskMini.Api.Services;
using TodayTaskMini.Tests.Helpers;

namespace TodayTaskMini.Tests;

public sealed class AuthAndIsolationTests
{
    private static AuthService CreateAuthService(TestDbScope scope)
        => new(
            scope.Db,
            scope.PasswordHasher,
            scope.RsaEncryption,
            new JwtTokenService(scope.JwtOptions, scope.Clock),
            scope.CurrentUser,
            scope.Clock);

    [Fact]
    public async Task LoginAsync_IssuesJwtWithRole_AndRejectsInvalidOrInactiveCredentials()
    {
        using var scope = new TestDbScope();
        await scope.SeedBasicMastersAsync();
        var authService = CreateAuthService(scope);

        // Valid admin login
        var adminRes = await authService.LoginAsync(new LoginRequest
        {
            Username = "ADMIN", // case-insensitive lookup
            Password = "Admin@1234"
        });
        Assert.False(string.IsNullOrWhiteSpace(adminRes.AccessToken));
        Assert.Equal(UserRoles.Admin, adminRes.User.Role);
        Assert.Equal("admin", adminRes.User.Username);

        var token = new JsonWebTokenHandler().ReadJsonWebToken(adminRes.AccessToken);
        Assert.Contains(token.Claims, c =>
            (c.Type == ClaimTypes.Role || c.Type == "role") && c.Value == UserRoles.Admin);

        // Wrong password -> 401
        await Assert.ThrowsAsync<UnauthorizedProblemException>(() => authService.LoginAsync(
            new LoginRequest { Username = "user01", Password = "WrongPassword" }));

        // Inactive user -> 401
        var user02 = await scope.Db.Users.FindAsync(scope.User02.Id);
        user02!.IsActive = false;
        await scope.Db.SaveChangesAsync();

        await Assert.ThrowsAsync<UnauthorizedProblemException>(() => authService.LoginAsync(
            new LoginRequest { Username = "user02", Password = "User@1234" }));

        // GetMe returns current authenticated user
        scope.SwitchUser(scope.User01);
        var me = await authService.GetMeAsync();
        Assert.Equal("user01", me.Username);
        Assert.Equal(UserRoles.User, me.Role);
    }

    [Fact]
    public async Task Tasks_AreStrictlyIsolatedPerEmployee_IncludingDailyQuotasAndIdorProtection()
    {
        using var scope = new TestDbScope();
        var (activeProject, _, activeCategory, _) = await scope.SeedBasicMastersAsync();
        var taskService = new TaskService(scope.Db, scope.Clock, scope.RulesOptions, scope.CurrentUser);
        var today = scope.Clock.BangkokToday;

        // user01 creates an 8h task
        scope.SwitchUser(scope.User01);
        var u1Task = await taskService.CreateAsync(new CreateTaskRequest
        {
            Title = "User01 private task",
            ProjectId = activeProject.Id,
            CategoryId = activeCategory.Id,
            TaskDate = today,
            Duration = 8m
        });

        // Switch to user02: must NOT see, edit, complete, or delete user01's task (404 IDOR guard)
        scope.SwitchUser(scope.User02);
        var u2Daily = await taskService.GetDailyAsync(today);
        Assert.Empty(u2Daily.Items);
        Assert.Equal(0m, u2Daily.TotalHours);

        Assert.Equal(0, (await taskService.GetPagedAsync(new TaskQueryParams())).TotalItems);
        Assert.Equal(0, (await taskService.GetSummaryAsync(null, null, null)).Total);

        await Assert.ThrowsAsync<NotFoundProblemException>(() => taskService.GetByIdAsync(u1Task.Id));
        await Assert.ThrowsAsync<NotFoundProblemException>(() => taskService.UpdateAsync(
            u1Task.Id,
            new UpdateTaskRequest
            {
                Title = "Hijack",
                ProjectId = activeProject.Id,
                CategoryId = activeCategory.Id,
                TaskDate = today,
                Duration = 1m
            }));
        await Assert.ThrowsAsync<NotFoundProblemException>(() =>
            taskService.CompleteAsync(u1Task.Id, new CompleteTaskRequest { Duration = 2m }));
        await Assert.ThrowsAsync<NotFoundProblemException>(() =>
            taskService.SoftDeleteAsync(u1Task.Id, new DeleteTaskRequest { Reason = "Attempt unauthorized delete" }));

        // Daily 14h quota is isolated: user02 adding 10h on the same day succeeds (8 + 10 = 18 across company, 10 for user02)
        var u2Task = await taskService.CreateAsync(new CreateTaskRequest
        {
            Title = "User02 own 10h task",
            ProjectId = activeProject.Id,
            CategoryId = activeCategory.Id,
            TaskDate = today,
            Duration = 10m
        });
        Assert.Equal(10m, u2Task.Duration);

        // Switch to Admin: ProjectService & CategoryService aggregate across ALL employees
        scope.SwitchUser(scope.AdminUser);
        var projectService = new ProjectService(scope.Db, scope.Clock, scope.CurrentUser);
        var projects = await projectService.GetAllAsync(null);
        var btTask = Assert.Single(projects, p => p.Code == "BT-TASK");
        Assert.Equal(2, btTask.TaskCount);
        Assert.Equal(18m, btTask.TotalHours);

        var categoryService = new CategoryService(scope.Db, scope.Clock, scope.CurrentUser);
        var categories = await categoryService.GetAllAsync(null);
        var devCat = Assert.Single(categories, c => c.Id == activeCategory.Id);
        Assert.Equal(2, devCat.TaskCount);
    }

    [Fact]
    public async Task RegisterAsync_CreatesUserAccount_RejectsInvalidAndDuplicate_AndStartsIsolated()
    {
        using var scope = new TestDbScope();
        await scope.SeedBasicMastersAsync();
        var authService = CreateAuthService(scope);

        // Invalid fields -> 400
        var exInvalid = await Assert.ThrowsAsync<ValidationProblemException>(() => authService.RegisterAsync(
            new RegisterRequest
            {
                Username = "ab",
                DisplayName = "A",
                Password = "short"
            }));
        Assert.True(exInvalid.Errors.ContainsKey("username"));
        Assert.True(exInvalid.Errors.ContainsKey("displayName"));
        Assert.True(exInvalid.Errors.ContainsKey("password"));

        // Duplicate username (case-insensitive) -> 409
        var exDup = await Assert.ThrowsAsync<ConflictProblemException>(() => authService.RegisterAsync(
            new RegisterRequest
            {
                Username = "USER01",
                DisplayName = "Duplicate User",
                Password = "Password@123"
            }));
        Assert.NotNull(exDup.Errors);
        Assert.True(exDup.Errors!.ContainsKey("username"));

        // Valid registration auto-issues JWT with role = 'user'
        var regRes = await authService.RegisterAsync(new RegisterRequest
        {
            Username = "  NewEmp_03  ",
            DisplayName = "  สมชาย ใจดี  ",
            Password = "NewUser@2026"
        });
        Assert.False(string.IsNullOrWhiteSpace(regRes.AccessToken));
        Assert.Equal("newemp_03", regRes.User.Username);
        Assert.Equal("สมชาย ใจดี", regRes.User.DisplayName);
        Assert.Equal(UserRoles.User, regRes.User.Role);

        // Verify password is stored hashed (not plain text) and can log in immediately
        var savedUser = await scope.Db.Users.FindAsync(regRes.User.Id);
        Assert.NotNull(savedUser);
        Assert.NotEqual("NewUser@2026", savedUser!.PasswordHash);

        var loginRes = await authService.LoginAsync(new LoginRequest
        {
            Username = "newemp_03",
            Password = "NewUser@2026"
        });
        Assert.Equal(regRes.User.Id, loginRes.User.Id);

        // Newly registered user sees 0 tasks (strict isolation)
        scope.SwitchUser(savedUser);
        var taskService = new TaskService(scope.Db, scope.Clock, scope.RulesOptions, scope.CurrentUser);
        Assert.Equal(0, (await taskService.GetSummaryAsync(null, null, null)).Total);
    }

    [Fact]
    public async Task Auth_SupportsRsaOaepEncryptedPassword_OnRegisterAndLogin()
    {
        using var scope = new TestDbScope();
        await scope.SeedBasicMastersAsync();

        var authService = CreateAuthService(scope);
        const string plainPassword = "RsaUser@2026";

        using var rsa = RSA.Create();
        rsa.ImportFromPem(scope.RsaEncryption.PublicKeyPem);

        var cipher1 = Convert.ToBase64String(
            rsa.Encrypt(Encoding.UTF8.GetBytes(plainPassword), RSAEncryptionPadding.OaepSHA256));
        var cipher2 = Convert.ToBase64String(
            rsa.Encrypt(Encoding.UTF8.GetBytes(plainPassword), RSAEncryptionPadding.OaepSHA256));

        // RSA-OAEP produces a unique ciphertext every time
        Assert.NotEqual(cipher1, cipher2);
        Assert.DoesNotContain(plainPassword, cipher1);

        var regRes = await authService.RegisterAsync(new RegisterRequest
        {
            Username = "rsa_emp01",
            DisplayName = "พนักงาน RSA",
            Password = null,
            EncryptedPassword = cipher1
        });
        Assert.Equal("rsa_emp01", regRes.User.Username);

        var loginRes = await authService.LoginAsync(new LoginRequest
        {
            Username = "rsa_emp01",
            Password = null,
            EncryptedPassword = cipher2
        });
        Assert.Equal(regRes.User.Id, loginRes.User.Id);
    }

    [Fact]
    public async Task AuthController_SetsHttpOnlyCookie_OmitsAccessTokenFromBody_AndClearsOnLogout()
    {
        using var scope = new TestDbScope();
        await scope.SeedBasicMastersAsync();

        var controller = new AuthController(CreateAuthService(scope), scope.RsaEncryption)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext()
            }
        };

        var loginResult = await controller.Login(
            new LoginRequest { Username = "admin", Password = "Admin@1234" },
            CancellationToken.None);

        var okResult = Assert.IsType<OkObjectResult>(loginResult.Result);
        var session = Assert.IsType<AuthSessionResponse>(okResult.Value);
        Assert.Equal("admin", session.User.Username);
        Assert.Equal(UserRoles.Admin, session.User.Role);
        Assert.Null(typeof(AuthSessionResponse).GetProperty("AccessToken"));

        var setCookieHeader = controller.Response.Headers.SetCookie.ToString();
        Assert.Contains($"{AuthCookieDefaults.AccessTokenCookieName}=", setCookieHeader);
        Assert.Contains("httponly", setCookieHeader, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=lax", setCookieHeader, StringComparison.OrdinalIgnoreCase);

        controller.Response.Headers.Clear();
        var logoutResult = controller.Logout();
        Assert.IsType<NoContentResult>(logoutResult);

        var clearedCookie = controller.Response.Headers.SetCookie.ToString();
        Assert.Contains($"{AuthCookieDefaults.AccessTokenCookieName}=;", clearedCookie);
    }

    [Fact]
    public async Task Auth_ChangePassword_ValidatesCurrentPassword_AndUpdatesHash()
    {
        using var scope = new TestDbScope();
        await scope.SeedBasicMastersAsync();

        scope.SwitchUser(scope.User01);
        var authService = CreateAuthService(scope);

        // Wrong current password -> 400
        await Assert.ThrowsAsync<ValidationProblemException>(() => authService.ChangePasswordAsync(
            new ChangePasswordRequest
            {
                CurrentPassword = "WrongPassword",
                NewPassword = "NewPass@2026"
            }));

        // Same current and new password -> 400
        await Assert.ThrowsAsync<ValidationProblemException>(() => authService.ChangePasswordAsync(
            new ChangePasswordRequest
            {
                CurrentPassword = "User@1234",
                NewPassword = "User@1234"
            }));

        using var rsa = RSA.Create();
        rsa.ImportFromPem(scope.RsaEncryption.PublicKeyPem);
        var encCurrent = Convert.ToBase64String(
            rsa.Encrypt(Encoding.UTF8.GetBytes("User@1234"), RSAEncryptionPadding.OaepSHA256));
        var encNew = Convert.ToBase64String(
            rsa.Encrypt(Encoding.UTF8.GetBytes("NewUserPass@99"), RSAEncryptionPadding.OaepSHA256));

        await authService.ChangePasswordAsync(new ChangePasswordRequest
        {
            EncryptedCurrentPassword = encCurrent,
            EncryptedNewPassword = encNew
        });

        await Assert.ThrowsAsync<UnauthorizedProblemException>(() => authService.LoginAsync(
            new LoginRequest { Username = "user01", Password = "User@1234" }));

        var loginRes = await authService.LoginAsync(new LoginRequest
        {
            Username = "user01",
            Password = "NewUserPass@99"
        });
        Assert.Equal("user01", loginRes.User.Username);
    }

    [Fact]
    public async Task UserAdmin_ListsUsers_ResetsPassword_AndBlocksSelfDeactivation()
    {
        using var scope = new TestDbScope();
        await scope.SeedBasicMastersAsync();
        scope.SwitchUser(scope.AdminUser);

        var userAdminService = new UserAdminService(
            scope.Db,
            scope.PasswordHasher,
            scope.RsaEncryption,
            scope.CurrentUser,
            scope.Clock);
        var authService = CreateAuthService(scope);

        var allUsers = await userAdminService.GetAllAsync();
        Assert.Equal(3, allUsers.Count);
        Assert.Equal("admin", allUsers[0].Username);

        using var rsa = RSA.Create();
        rsa.ImportFromPem(scope.RsaEncryption.PublicKeyPem);
        var encReset = Convert.ToBase64String(
            rsa.Encrypt(Encoding.UTF8.GetBytes("ResetByAdmin@2026"), RSAEncryptionPadding.OaepSHA256));

        await userAdminService.ResetPasswordAsync(scope.User02.Id, new ResetUserPasswordRequest
        {
            EncryptedNewPassword = encReset
        });

        var loginAfterReset = await authService.LoginAsync(new LoginRequest
        {
            Username = "user02",
            Password = "ResetByAdmin@2026"
        });
        Assert.Equal("user02", loginAfterReset.User.Username);

        await Assert.ThrowsAsync<ConflictProblemException>(() => userAdminService.UpdateStatusAsync(
            scope.AdminUser.Id,
            new UpdateUserStatusRequest { IsActive = false }));

        var deactivated = await userAdminService.UpdateStatusAsync(
            scope.User02.Id,
            new UpdateUserStatusRequest { IsActive = false });
        Assert.False(deactivated.IsActive);

        await Assert.ThrowsAsync<UnauthorizedProblemException>(() => authService.LoginAsync(
            new LoginRequest { Username = "user02", Password = "ResetByAdmin@2026" }));
    }
}
