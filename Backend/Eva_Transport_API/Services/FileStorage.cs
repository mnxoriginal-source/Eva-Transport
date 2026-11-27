using Eva_Transport_API.Infrastructure;
using Microsoft.Extensions.Options;

namespace Eva_Transport_API.Services
{
    public interface IFileStorage
    {
        /// <summary>Validates and stores an upload. Returns (storedName, contentType).</summary>
        Task<(string StoredName, string ContentType)> SaveAsync(IFormFile file, CancellationToken ct = default);
        Stream OpenRead(string storedName);
        void TryDelete(string storedName);
    }

    /// <summary>
    /// Stores files outside the web root under random names. Only an allow-list of types is accepted and
    /// the file signature ("magic bytes") must match the extension, so renamed executables are rejected.
    /// </summary>
    public sealed class LocalFileStorage(IOptions<UploadOptions> options, IHostEnvironment env, ILogger<LocalFileStorage> logger) : IFileStorage
    {
        private static readonly Dictionary<string, (string ContentType, byte[][] Signatures)> Allowed = new(StringComparer.OrdinalIgnoreCase)
        {
            [".jpg"] = ("image/jpeg", [[0xFF, 0xD8, 0xFF]]),
            [".jpeg"] = ("image/jpeg", [[0xFF, 0xD8, 0xFF]]),
            [".png"] = ("image/png", [[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]]),
            [".webp"] = ("image/webp", [[0x52, 0x49, 0x46, 0x46]]),
            [".pdf"] = ("application/pdf", [[0x25, 0x50, 0x44, 0x46]]),
        };

        public static IReadOnlyCollection<string> AllowedExtensions => Allowed.Keys;

        private string Root
        {
            get
            {
                var dir = options.Value.Directory;
                var root = Path.IsPathRooted(dir) ? dir : Path.Combine(env.ContentRootPath, dir);
                Directory.CreateDirectory(root);
                return root;
            }
        }

        public async Task<(string StoredName, string ContentType)> SaveAsync(IFormFile file, CancellationToken ct = default)
        {
            if (file.Length == 0) throw new BadRequestException("The file is empty.");
            if (file.Length > options.Value.MaxFileBytes)
                throw new BadRequestException($"The file exceeds the maximum size of {options.Value.MaxFileBytes / (1024 * 1024)} MB.");
            var ext = Path.GetExtension(file.FileName);
            if (string.IsNullOrEmpty(ext) || !Allowed.TryGetValue(ext, out var spec))
                throw new BadRequestException($"File type not allowed. Allowed: {string.Join(", ", Allowed.Keys)}.");

            var header = new byte[12];
            await using (var s = file.OpenReadStream())
            {
                var read = await s.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, ct);
                var matches = spec.Signatures.Any(sig => read >= sig.Length && header.AsSpan(0, sig.Length).SequenceEqual(sig));
                // RIFF is a generic container (WAV, AVI…): WebP must also carry "WEBP" at offset 8.
                if (matches && spec.ContentType == "image/webp") matches = read >= 12 && header.AsSpan(8, 4).SequenceEqual("WEBP"u8);
                if (!matches)
                    throw new BadRequestException("The file content does not match its extension.");
            }

            var stored = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
            var path = Path.Combine(Root, stored);
            await using (var target = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            await using (var source = file.OpenReadStream())
                await source.CopyToAsync(target, ct);
            return (stored, spec.ContentType);
        }

        public Stream OpenRead(string storedName)
        {
            // storedName comes from the database (GUID), but guard against path traversal anyway.
            var name = Path.GetFileName(storedName);
            var path = Path.Combine(Root, name);
            if (!File.Exists(path)) throw new NotFoundException("The file is no longer available.");
            return new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        }

        public void TryDelete(string storedName)
        {
            try
            {
                var path = Path.Combine(Root, Path.GetFileName(storedName));
                if (File.Exists(path)) File.Delete(path);
            }
            catch (Exception ex) { logger.LogWarning(ex, "Could not delete stored file {File}", storedName); }
        }
    }
}
