# EVA Transport – Setup & Deployment Guide

## 1. Prerequisites

| Tool | Version used |
|---|---|
| .NET SDK | 11.0.100 (`net11.0`) |
| SQL Server | 2019+ / Express / LocalDB (tested on SQL Server 2022, `localhost`) |
| Node.js + npm | Node 20+ |
| EF Core CLI | local tool, restored with `dotnet tool restore` (in `Backend/`) |

Project layout:

```
Eva-Transport/
├─ Backend/
│  ├─ Eva_Transport_API.slnx
│  ├─ Eva_Transport_API/          ← ASP.NET Core Web API (startup project)
│  ├─ Eva_Transport_API.Tests/    ← xUnit integration tests
│  ├─ appsettings.Production.example.json, .env.example
└─ Frontend/eva-fleet-navigator-main/   ← React + Vite SPA (.env.example)
```

## 2. Database (SQL Server)

1. Set the connection string `ConnectionStrings:DefaultConnection` (default: `database=Eva_Transport_API;Data Source=localhost;Integrated Security=True;Encrypt=True;Trust Server Certificate=True`).
2. **Back up an existing database first**:
   ```sql
   BACKUP DATABASE [Eva_Transport_API] TO DISK = N'...\Eva_Transport_API_before_update.bak' WITH COPY_ONLY, CHECKSUM;
   ```
3. Apply migrations:
   ```powershell
   cd Backend
   dotnet tool restore
   dotnet tool run dotnet-ef database update --project Eva_Transport_API
   ```
   Migrations live in `Backend/Eva_Transport_API/Data/`:
   - `20261113192738_FirstMig` – baseline, matches the schema that was already in the database.
   - `20261127213305_IdentityAndOperations` – adds Identity, messaging, notifications, reports, GPS and extends existing tables. It only **adds** columns/tables and **widens** columns; no data is removed.
4. Safety guard: if `BusDrivers`/`TruckDrivers` already contain rows, the second migration stops (drivers now require a `CompanyId`, which cannot be guessed). In that case run first:
   ```sql
   ALTER TABLE BusDrivers ADD CompanyId int NULL;  -- then UPDATE each driver with the right company
   ```
   or contact the developer to add a data-specific step.
5. Roll back if ever needed: `dotnet tool run dotnet-ef database update FirstMig --project Eva_Transport_API` (verified on a copy of the real database).
6. Alternatively set `Database:ApplyMigrationsOnStartup=true` (applies pending migrations at start-up; recommended only for single-instance deployments).

> The real `Eva_Transport_API` database on this machine was backed up to
> `C:\Program Files\Microsoft SQL Server\MSSQL16.MSSQLSERVER\MSSQL\Backup\Eva_Transport_API_pre_IdentityAndOperations.bak`
> and then migrated; all existing rows (2 companies, 1 bus, 1 employee) were preserved.

## 3. Backend configuration

All settings are in `appsettings.json` (non-secret defaults) and can be overridden by environment variables (`Section__Key`), user-secrets (development) or `appsettings.Production.json`. See `Backend/.env.example` and `Backend/appsettings.Production.example.json`.

### Secrets (never commit)

| Setting | Purpose |
|---|---|
| `Jwt:SigningKey` | HMAC-SHA256 key, ≥ 32 bytes. The API refuses to start without it. |
| `Bootstrap:SetupToken` | One-time token for creating the first admin. Remove after use. |
| `Email:SmtpUser`, `Email:SmtpPassword` | SMTP credentials. |
| Connection string password | SQL authentication in production. |

Development (already done on this machine, values stored outside the repo):
```powershell
cd Backend/Eva_Transport_API
dotnet user-secrets set "Jwt:SigningKey" "<48+ random bytes, base64>"
dotnet user-secrets set "Bootstrap:SetupToken" "<random string>"
dotnet user-secrets list
```

### JWT / sessions
- Access token: 15 min (`Jwt:AccessTokenMinutes`), kept **in memory** by the SPA.
- Refresh token: 7 days (`Jwt:RefreshTokenDays`), opaque, stored hashed (SHA-256) in `RefreshTokens`, sent as an **httpOnly** cookie `eva_refresh` (path `/api/auth`), rotated on every refresh; re-use of a rotated token revokes all of the user's sessions.
- `Jwt:RefreshCookieSecure` must be `true` in production (HTTPS). Development sets it to `false` in `appsettings.Development.json`.
- `Jwt:RefreshCookieSameSite`: `Lax` when SPA and API share a site (recommended: serve both behind one domain); `None` (+HTTPS) when they are on different sites.
- Deactivation, password change/reset and role changes invalidate existing access tokens within ~30 s (security-stamp check) and revoke refresh tokens immediately.

### Email
| Provider | Use |
|---|---|
| `File` (default) | Development. Emails are written as `.eml` files to `App_Data/emails` (open them with any mail client; links inside are real). |
| `Smtp` | Production. Any SMTP server/relay (Microsoft 365 `smtp.office365.com:587 StartTls`, Gmail/Workspace with an app password `smtp.gmail.com:587`, SendGrid `smtp.sendgrid.net:587` user `apikey`, Mailgun, Amazon SES SMTP). |

Required for `Smtp`: `Email:SmtpHost`, `SmtpPort`, `SmtpSecurity` (`StartTls` / `SslOnConnect` / `None`), `SmtpUser`, `SmtpPassword`, `FromAddress` (must be allowed by the provider; configure SPF/DKIM). `App:FrontendBaseUrl` must be the public SPA URL – it is used in invitation and reset links.

### CORS
`Cors:AllowedOrigins` – list the exact SPA origin(s). Not needed when the SPA is served from the same origin (dev proxy / reverse proxy).

### Uploads
`Uploads:Directory` (default `App_Data/uploads`, outside the web root), `MaxFileBytes` (10 MB), `MaxFilesPerReport` (10). Allowed: jpg, jpeg, png, webp, pdf; the file signature must match the extension. Use a persistent volume and include it in backups.

### Geocoding
OpenStreetMap Nominatim via the API proxy (`/api/geocoding/*`), cached 12 h and throttled to 1 request/second (usage policy). Set `Geocoding:UserAgent` (and optionally `Geocoding:Email`) to identify your deployment. For heavy use, point `Geocoding:BaseUrl` to a self-hosted Nominatim or a commercial Nominatim-compatible service.

### Business time zone
`App:TimeZone` (default `Africa/Cairo`, includes Egypt DST) defines the local business day used for "today", daily statistics and trip dates. Timestamps remain stored in UTC.

### Rate limiting
Login / password / invitation / setup endpoints: `RateLimiting:AuthPermitPerMinute` per client IP (default 30 – staff often share one office/NAT IP; per-account brute force is stopped by Identity lockout after 5 failures). `X-Forwarded-For` is only honoured from loopback or the proxies listed in `App:TrustedProxies`. GPS: 120/min per user. Geocoding: 30/min per user. Exceeding returns HTTP 429.

## 4. Run locally

Backend:
```powershell
cd Backend/Eva_Transport_API
dotnet run --launch-profile http        # http://localhost:5017, Swagger at /swagger
```

Frontend:
```powershell
cd Frontend/eva-fleet-navigator-main
npm install
npm run dev                             # http://localhost:8080 (proxies /api and /hubs to :5017)
```

`.env` (copy from `.env.example`): leave `VITE_API_BASE_URL` empty in development so the Vite proxy is used (same origin → the refresh cookie and SignalR work without CORS).

## 5. Initial administrator

There is **no public sign-up**. Create the first admin once:

1. Set `Bootstrap:SetupToken` (user-secrets or environment variable) and start the API.
2. Open `http://localhost:8080/setup` (the login page shows a "First run?" link while no admin exists).
3. Enter the setup token, name, email and a strong password.
4. **Remove `Bootstrap:SetupToken`** from the configuration and restart. The endpoint also refuses to work once an admin exists.

API alternative: `POST /api/setup/admin` `{ setupToken, fullName, email, password }`.

## 6. Creating users (invitation workflow)

Admin → **Users** → *Create account & send invitation*: name, email, role, company and the linked Employee / Bus driver / Truck driver record (required for those roles). The user receives an email with a single-use link (`/accept-invitation?token=…`, valid `App:InvitationExpiryHours`, default 72 h), sets their own password and can then sign in. Admin can resend (old link is revoked), deactivate/activate, edit role/company/link, or delete accounts without history.

## 7. GPS tracking

The location source is the **driver's own device**: Bus/Truck driver dashboard → *Location sharing* → *Start sharing*. The browser asks for location permission; fixes are sent at most every 10 s to `POST /api/locations` and broadcast in real time to the company's supervisors/admins and to employees on the active trip. Requirements: HTTPS (or `localhost`), location permission, the driver must be assigned to the vehicle. Dedicated GPS hardware can post to the same endpoint using a driver account token (see API_DOCUMENTATION.md). Vehicles without data are shown as "location unavailable"; nothing is invented.

## 8. Map tiles

Default: official OpenStreetMap tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) with required attribution, rendered dark in dark mode. The OSM tile server has a fair-use policy – for production traffic set `VITE_MAP_TILE_URL` / `VITE_MAP_ATTRIBUTION` to a provider such as MapTiler, Stadia Maps or Thunderforest (API key in the URL), and `VITE_MAP_DARK_FILTER=false` if the tiles are already dark. (The previously used CARTO URL now requires an API key.)

## 9. Tests

```powershell
cd Backend
dotnet test                              # 35 tests (integration + unit); creates and drops a temporary SQL Server DB
```
Set `EVA_TEST_SQLSERVER` to use another SQL Server instance (Windows authentication).

```powershell
cd Frontend/eva-fleet-navigator-main
npm test                                 # 14 Vitest tests
npx tsc -p tsconfig.app.json --noEmit
npm run build
```

## 10. Production deployment

1. Build: `dotnet publish Backend/Eva_Transport_API -c Release -o out/api` and `npm ci && npm run build` (output `dist/`).
2. Host the API (IIS, Kestrel behind Nginx/Apache, Azure App Service, container). Set `ASPNETCORE_ENVIRONMENT=Production` and all variables from `Backend/.env.example`.
3. Serve `dist/` from the same domain as the API (recommended), e.g. Nginx: `/` → SPA with `try_files $uri /index.html`; `/api`, `/hubs`, `/health` → API (enable WebSocket upgrade for `/hubs`). Forwarded headers are honoured (`X-Forwarded-For/Proto`).
   If the SPA is on another domain: build with `VITE_API_BASE_URL=https://api.example.com`, add the SPA origin to `Cors:AllowedOrigins`, and set `Jwt:RefreshCookieSameSite=None`.
4. HTTPS is mandatory (secure cookies, geolocation). HSTS is enabled outside Development.
5. Run migrations as a deployment step (back up first).
6. SignalR with multiple API instances needs a backplane (Redis or Azure SignalR Service) – not configured; a single instance works out of the box.
7. Health check: `GET /health` (checks the database).
8. Back up SQL Server and the uploads directory.
