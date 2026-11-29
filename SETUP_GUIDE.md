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

### Two databases: real data and test data

| Database | Used for | Contents |
|---|---|---|
| `Eva_Transport_API` | the real system (default connection string in `appsettings.json`) | real companies, fleet, people – **never put test data here** |
| `Eva_Transport_API_Dev` | trying the app / demos | 4 test accounts, 1 company, 1 bus, 1 truck, 1 bus trip, 1 delivery, 1 employee without a login |

**Switch** by choosing the launch profile (the frontend needs no change – both use port 5017):
```powershell
cd Backend/Eva_Transport_API
dotnet run --launch-profile http             # real database  Eva_Transport_API
dotnet run --launch-profile http-dev-data    # test database  Eva_Transport_API_Dev (migrated automatically at start-up)
```
Stop one before starting the other. Outside `dotnet run`, set the environment variable
`ConnectionStrings__DefaultConnection` to `Data Source=localhost;Database=Eva_Transport_API_Dev;Integrated Security=True;Encrypt=True;Trust Server Certificate=True`.

**(Re)create the test data** – it is added through the API, like an administrator would:
```powershell
# 1. start the API on the dev database with a one-off setup token (only needed while the dev DB has no admin)
$env:Bootstrap__SetupToken = "<any long random value>"; dotnet run --launch-profile http-dev-data
# 2. in another terminal, from the repository root
$env:EVA_API = "http://localhost:5017"; $env:EVA_SETUP_TOKEN = "<same value>"; node Backend/scripts/seed-dev-data.mjs
```
The script is safe to re-run and **refuses to touch a database that already has another administrator** (i.e. the real one).
To start completely fresh: `DROP DATABASE [Eva_Transport_API_Dev]` in SSMS, then repeat the two steps.

Test accounts (dev database only; the three non-admins must choose their own password at first sign-in):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@eva-dev.test` | `Admin#Dev2026` |
| Employee | `employee@eva-dev.test` | `Start#Dev2026` (first sign-in) |
| Bus driver | `busdriver@eva-dev.test` | `Start#Dev2026` (first sign-in) |
| Truck driver | `truckdriver@eva-dev.test` | `Start#Dev2026` (first sign-in) |

If someone already changed a password, sign in as the admin and use **Reset password** on that person.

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
Login / password / setup endpoints: `RateLimiting:AuthPermitPerMinute` per client IP (default 30 – staff often share one office/NAT IP; per-account brute force is stopped by Identity lockout after 5 failures). `X-Forwarded-For` is only honoured from loopback or the proxies listed in `App:TrustedProxies`. GPS: 120/min per user. Geocoding: 30/min per user. Exceeding returns HTTP 429.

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

## 6. Creating accounts

Only the administrator creates accounts – there are no invitation emails.

- **Users → Create account**: pick the role first (Admin / Bus driver / Truck driver / Employee); the role's fields appear (company, pickup location with address search or map pin, licence, assigned bus/truck …). Enter the email and a password (or press *Generate*).
- **Employees → Add employee** and **Drivers → Add driver** do the same for that role. The login and the employee/driver record are created together in one transaction – if anything fails, nothing is saved.
- A dialog shows the email and password **once**, with a copy button. Give them to the person.
- Non-admins must **choose their own password at first sign-in** (and again after an administrator reset). Until then the API refuses everything except signing in, reading their own account, changing the password and signing out.
- One driver per vehicle and one vehicle per driver. Choosing a vehicle that someone else drives asks "This vehicle is assigned to X. Move it to this driver?".
- Edit the person to change their details, email, vehicle or active state (deactivating also blocks the login). Use **Reset password** (key icon) if they forget it – there is no self-service reset because email is not configured.
- Employees/drivers created before logins became mandatory show **No login** and a **Create login** button.
- Delete removes the login and the record; people with trips, reports or messages cannot be deleted – deactivate them instead.
- Only the administrator can edit profiles. The other roles see their profile as read-only.

## 7. GPS tracking

The location source is the **driver's own device**: Bus/Truck driver dashboard → *Location sharing* → *Start sharing*. The browser asks for location permission; fixes are sent at most every 10 s to `POST /api/locations` and broadcast in real time to the company's supervisors/admins and to employees on the active trip. Requirements: HTTPS (or `localhost`), location permission, the driver must be assigned to the vehicle. Dedicated GPS hardware can post to the same endpoint using a driver account token (see API_DOCUMENTATION.md). Vehicles without data are shown as "location unavailable"; nothing is invented.

Sharing only runs while the dashboard page is open: the driver sees "Keep this page open while driving", and the page asks the browser to keep the screen on (Screen Wake Lock) while sharing. Browsers stop it when the tab is closed, another app is opened or the phone is locked, so **production needs a background tracker** (a native Android/iOS app, or a PWA in a native wrapper) posting to the same endpoint.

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

## 11. Sharing the source code

Build output, dependencies and secrets are git-ignored (`bin/`, `obj/`, `.vs/`, `node_modules/`, `dist/`, `.env`, `appsettings.*.local.json`). Only the `.env.example` files are committed. To hand in or send the project, zip what git tracks instead of the folder on disk (which still contains those folders):

```powershell
git archive --format=zip -o eva-transport.zip HEAD
```

## 12. Testing on your phone over HTTPS (GPS sharing)

Phones only allow location access on HTTPS pages. The simplest way from Windows is a **Microsoft dev tunnel**: it gives your PC's dev server an `https://…devtunnels.ms` address with a real certificate, so nothing has to be installed on the phone. The tunnel is **private** – only you (signed in with the same Microsoft or GitHub account) can open it.

One-time setup (PowerShell):
```powershell
winget install Microsoft.devtunnel        # then close and reopen PowerShell
devtunnel user login                       # or: devtunnel user login -g  (GitHub account)
devtunnel create eva-phone                 # a fixed tunnel, so the phone address never changes
devtunnel port create eva-phone -p 8080
```

Every time you test:
```powershell
# 1. API on the dev database (terminal 1)
cd Backend/Eva_Transport_API; dotnet run --launch-profile http-dev-data
# 2. Web app (terminal 2) – it forwards /api and /hubs to the API, so only port 8080 needs the tunnel
cd Frontend/eva-fleet-navigator-main; npm run dev
# 3. Tunnel (terminal 3) – prints "Connect via browser: https://<id>-8080.<region>.devtunnels.ms"
devtunnel host eva-phone
```
On the phone: open that `https://…-8080….devtunnels.ms` address → sign in with the same Microsoft/GitHub account when asked → press **Continue** on the dev-tunnels notice → sign in to EVA as a bus or truck driver → **Start sharing** → allow location. Keep the page open and the screen on while testing (the app also asks the browser to keep the screen awake).

The Vite dev server only accepts the tunnel's host names (`server.allowedHosts` in `vite.config.ts`). Stop the tunnel with Ctrl+C when you are done. Avoid `--allow-anonymous`: it would let anyone with the link open your dev site.

## 13. Testing the ETA without a bus (fake GPS)

`Backend/scripts/fake-gps.mjs` signs in as a bus driver and drives that driver's current (or next) trip along its planned path – start → each waiting pickup point → destination – posting a GPS fix every 2 s, waiting at each stop and marking the worker picked up. Use the **dev database** only.

1. In the app (as admin) make sure the driver has a trip today with at least one worker who has a pickup point (Trips → Add; picking the bus fills in its driver).
2. Run the API on the dev database (`dotnet run --launch-profile http-dev-data`) and the web app.
3. In another terminal, from the repository root:
   ```powershell
   $env:EVA_API="http://localhost:5017"; $env:EVA_DRIVER_EMAIL="busdriver@eva-dev.test"; $env:EVA_DRIVER_PASSWORD="<that driver's password>"
   node Backend/scripts/fake-gps.mjs                 # 40 km/h; add --speed 120 to go faster
   ```
   The script starts a scheduled trip and prints the ETA the server computes.
4. Watch as the worker (another browser or a private window): the dashboard and the map show **"Your bus arrives in ~X min"**, updating with every fix; a notification arrives when the bus is ~1 km away and another when it arrives. As the bus driver, the Status tab shows the ETA to the next stop.
5. Stop the script (Ctrl+C) and wait 2 minutes: the worker sees **"Waiting for GPS"** instead of a number.

Options: `--speed <km/h>`, `--interval <s>`, `--trip <id>`, `--dwell <s>`, `--no-pickup`, `--no-start`. The ETA uses the remaining distance along the planned path (through the remaining pickup points in order) ÷ the bus's average speed over its last few GPS fixes; there is no number when the newest fix is older than 2 minutes or the bus is stopped.

## 14. Presentation database (Eva_Transport_API_Demo)

A third database with realistic, fictional data for demos – the real database is never touched.

| Database | Start the API with |
|---|---|
| `Eva_Transport_API` (real) | `dotnet run --launch-profile http` |
| `Eva_Transport_API_Dev` (testing) | `dotnet run --launch-profile http-dev-data` |
| `Eva_Transport_API_Demo` (presentation) | `dotnet run --launch-profile http-demo-data` |

Contents: 2 companies (Horizon Ceramics, Green Valley Foods), 4 buses, 2 trucks, 4 bus drivers, 2 truck drivers, 25 employees with pickup points on real Cairo streets (Nasr City, Heliopolis, Maadi, Giza), today's trips (one running, two finished this morning, two later today, one delivery on the road), 4 reports in different states with replies, 3 conversations and a broadcast. People, companies and plates are invented.

Logins (demo database only; first sign-in already done, so no password change is asked):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@eva-demo.test` | `Demo#Admin2026` |
| Bus driver (running trip) | `hassan.mahmoud@horizon-ceramics.test` | `Demo#User2026` |
| Truck driver (delivery on the road) | `karim.saeed@horizon-ceramics.test` | `Demo#User2026` |
| Employee (on the running trip, still waiting) | `nour.ashraf@horizon-ceramics.test` | `Demo#User2026` |
| Employee (sent a report) | `mona.adel@horizon-ceramics.test` | `Demo#User2026` |
| Any other person | `firstname.lastname@horizon-ceramics.test` / `@green-valley.test` | `Demo#User2026` |

**Re-create it on the presentation day** (trip times are relative to when the script runs):
```powershell
# 1. remove the old copy (SSMS or sqlcmd):  DROP DATABASE [Eva_Transport_API_Demo]
# 2. start the API on the empty demo database with a one-off setup token
cd Backend/Eva_Transport_API
$env:Bootstrap__SetupToken = "<any long random value>"; dotnet run --launch-profile http-demo-data
# 3. in another terminal, from the repository root (takes ~5 minutes because sign-ins are rate-limited)
$env:EVA_API = "http://localhost:5017"; $env:EVA_SETUP_TOKEN = "<same value>"; node Backend/scripts/seed-demo-data.mjs
```
The script stops without changes unless the API reports the database `Eva_Transport_API_Demo`.

**Live bus during the presentation:** the running trip has no GPS yet ("Waiting for GPS"). To make the bus move and the ETA count down, run the fake-GPS script (§13) with Hassan's login:
```powershell
$env:EVA_API="http://localhost:5017"; $env:EVA_DRIVER_EMAIL="hassan.mahmoud@horizon-ceramics.test"; $env:EVA_DRIVER_PASSWORD="Demo#User2026"
node Backend/scripts/fake-gps.mjs --speed 60
```

## 15. A temporary public link for a demo (Cloudflare quick tunnel)

Gives anyone a link to the site running on your PC – no account needed. Use it **only with the presentation database**, and close it when the demo is over (anyone with the link can open the site while it runs).

One-time: `winget install Cloudflare.cloudflared` (then reopen PowerShell).

Every time:
```powershell
# 1. API on the presentation database (terminal 1)
cd Backend/Eva_Transport_API; dotnet run --launch-profile http-demo-data
# 2. Web app (terminal 2) – forwards /api and /hubs to the API, so only port 8080 is shared
cd Frontend/eva-fleet-navigator-main; npm run dev
# 3. Tunnel (terminal 3) – prints "https://<random words>.trycloudflare.com"
cloudflared tunnel --url http://localhost:8080
```
Send that address to people. Your PC must stay on and awake; the address changes every time you start the tunnel. Stop with Ctrl+C in terminal 3. The first page load is slow (the dev server sends many small files); later pages are quicker.
