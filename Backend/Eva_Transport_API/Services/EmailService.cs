using System.Net;
using Eva_Transport_API.Infrastructure;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Options;
using MimeKit;

namespace Eva_Transport_API.Services
{
    public interface IEmailSender
    {
        Task SendAsync(string toEmail, string toName, string subject, string htmlBody, CancellationToken ct = default);
    }

    /// <summary>Production sender (any SMTP server: Office 365, Gmail/Workspace, SendGrid SMTP relay, Mailgun, ...).</summary>
    public sealed class SmtpEmailSender(IOptions<EmailOptions> options, ILogger<SmtpEmailSender> logger) : IEmailSender
    {
        public async Task SendAsync(string toEmail, string toName, string subject, string htmlBody, CancellationToken ct = default)
        {
            var o = options.Value;
            var msg = EmailMessageFactory.Create(o, toEmail, toName, subject, htmlBody);
            using var client = new SmtpClient();
            var security = o.SmtpSecurity switch
            {
                "SslOnConnect" => SecureSocketOptions.SslOnConnect,
                "None" => SecureSocketOptions.None,
                _ => SecureSocketOptions.StartTls
            };
            await client.ConnectAsync(o.SmtpHost, o.SmtpPort, security, ct);
            if (!string.IsNullOrEmpty(o.SmtpUser))
                await client.AuthenticateAsync(o.SmtpUser, o.SmtpPassword ?? string.Empty, ct);
            await client.SendAsync(FormatOptions.Default, new MailKit.SendRequest(msg), ct);
            await client.DisconnectAsync(true, ct);
            logger.LogInformation("Email '{Subject}' sent to {Recipient}", subject, MaskEmail(toEmail));
        }

        internal static string MaskEmail(string email)
        {
            var at = email.IndexOf('@');
            return at <= 1 ? "***" : email[0] + "***" + email[at..];
        }
    }

    /// <summary>Development sender: writes RFC 822 .eml files that can be opened with any mail client.</summary>
    public sealed class FileEmailSender(IOptions<EmailOptions> options, IHostEnvironment env, ILogger<FileEmailSender> logger) : IEmailSender
    {
        public async Task SendAsync(string toEmail, string toName, string subject, string htmlBody, CancellationToken ct = default)
        {
            var o = options.Value;
            var dir = Path.IsPathRooted(o.PickupDirectory) ? o.PickupDirectory : Path.Combine(env.ContentRootPath, o.PickupDirectory);
            Directory.CreateDirectory(dir);
            var msg = EmailMessageFactory.Create(o, toEmail, toName, subject, htmlBody);
            var path = Path.Combine(dir, $"{DateTime.UtcNow:yyyyMMddHHmmssfff}-{Guid.NewGuid():N}.eml");
            await msg.WriteToAsync(path, ct);
            logger.LogInformation("Email '{Subject}' for {Recipient} written to pickup directory", subject, SmtpEmailSender.MaskEmail(toEmail));
        }
    }

    internal static class EmailMessageFactory
    {
        public static MimeMessage Create(EmailOptions o, string toEmail, string toName, string subject, string htmlBody)
        {
            var msg = new MimeMessage();
            msg.From.Add(new MailboxAddress(o.FromName, o.FromAddress));
            msg.To.Add(new MailboxAddress(toName, toEmail));
            msg.Subject = subject;
            msg.Body = new BodyBuilder { HtmlBody = htmlBody }.ToMessageBody();
            return msg;
        }
    }

    /// <summary>Builds the transactional emails. All user-provided values are HTML-encoded.</summary>
    public interface IAccountEmails
    {
        Task SendInvitationAsync(string email, string name, string token, DateTime expiresAt, CancellationToken ct = default);
        Task SendPasswordResetAsync(string email, string name, string userId, string token, CancellationToken ct = default);
        Task SendPasswordChangedAsync(string email, string name, CancellationToken ct = default);
        Task SendAccountStatusAsync(string email, string name, bool active, CancellationToken ct = default);
    }

    public sealed class AccountEmails(IEmailSender sender, IOptions<AppOptions> app) : IAccountEmails
    {
        private string Base => app.Value.FrontendBaseUrl.TrimEnd('/');

        public Task SendInvitationAsync(string email, string name, string token, DateTime expiresAt, CancellationToken ct = default)
        {
            var link = $"{Base}/accept-invitation?token={Uri.EscapeDataString(token)}";
            var body = Layout(name,
                "An EVA Transport account has been created for you by an administrator.",
                "Set your password", link,
                $"This link expires on {expiresAt:yyyy-MM-dd HH:mm} UTC and can be used once. If you did not expect this email you can ignore it.");
            return sender.SendAsync(email, name, "You're invited to EVA Transport", body, ct);
        }

        public Task SendPasswordResetAsync(string email, string name, string userId, string token, CancellationToken ct = default)
        {
            var link = $"{Base}/reset-password?uid={Uri.EscapeDataString(userId)}&token={Uri.EscapeDataString(token)}";
            var body = Layout(name, "We received a request to reset your EVA Transport password.", "Reset password", link,
                "If you did not request this, you can ignore this email – your password will not change.");
            return sender.SendAsync(email, name, "Reset your EVA Transport password", body, ct);
        }

        public Task SendPasswordChangedAsync(string email, string name, CancellationToken ct = default)
        {
            var body = Layout(name, "Your EVA Transport password was changed. All other sessions were signed out.", null, null,
                "If this was not you, contact your administrator immediately.");
            return sender.SendAsync(email, name, "Your EVA Transport password was changed", body, ct);
        }

        public Task SendAccountStatusAsync(string email, string name, bool active, CancellationToken ct = default)
        {
            var text = active ? "Your EVA Transport account has been activated." : "Your EVA Transport account has been deactivated by an administrator.";
            return sender.SendAsync(email, name, active ? "Account activated" : "Account deactivated", Layout(name, text, null, null, null), ct);
        }

        private static string Layout(string name, string intro, string? buttonText, string? link, string? footer)
        {
            var n = WebUtility.HtmlEncode(name);
            var button = link is null ? string.Empty :
                $"<p style=\"margin:24px 0\"><a href=\"{WebUtility.HtmlEncode(link)}\" style=\"background:#ffc528;color:#040707;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600\">{WebUtility.HtmlEncode(buttonText)}</a></p>" +
                $"<p style=\"font-size:12px;color:#666\">Or paste this link into your browser:<br>{WebUtility.HtmlEncode(link)}</p>";
            return $"<div style=\"font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px\"><h2 style=\"color:#040707\">EVA Transport</h2><p>Hello {n},</p><p>{WebUtility.HtmlEncode(intro)}</p>{button}<p style=\"font-size:12px;color:#666\">{WebUtility.HtmlEncode(footer ?? string.Empty)}</p></div>";
        }
    }
}
