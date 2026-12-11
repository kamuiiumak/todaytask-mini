using TodayTaskMini.Api.Entities;

namespace TodayTaskMini.Api.Services;

public interface IJwtTokenService
{
    (string Token, DateTimeOffset ExpiresAt) GenerateToken(User user);
}
