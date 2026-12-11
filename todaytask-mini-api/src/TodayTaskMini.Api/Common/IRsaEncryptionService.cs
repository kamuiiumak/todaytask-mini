using System.Security.Cryptography;
using System.Text;

namespace TodayTaskMini.Api.Common;

public interface IRsaEncryptionService
{
    string PublicKeyPem { get; }
    string Decrypt(string cipherTextBase64);
}

public sealed class RsaEncryptionService : IRsaEncryptionService, IDisposable
{
    private readonly RSA _rsa;

    public RsaEncryptionService()
    {
        _rsa = RSA.Create(2048);
        PublicKeyPem = _rsa.ExportSubjectPublicKeyInfoPem();
    }

    public string PublicKeyPem { get; }

    public string Decrypt(string cipherTextBase64)
    {
        var cipherBytes = Convert.FromBase64String(cipherTextBase64);
        var plainBytes = _rsa.Decrypt(cipherBytes, RSAEncryptionPadding.OaepSHA256);
        return Encoding.UTF8.GetString(plainBytes);
    }

    public void Dispose() => _rsa.Dispose();
}
