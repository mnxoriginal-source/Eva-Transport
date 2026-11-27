# EVA Transport – Final Verification Report

Date: 2026-11-28 · Scope: the code, database and builds as they exist in this workspace at the end of verification.

**Verdict: functionally complete and verified for local/development use. It is _not_ production-ready yet.** Production needs SMTP credentials, HTTPS hosting, production secrets and a map-tile provider, and those have not been set up or tested (§5).

How each claim was checked:
- **[T]** an automated test that runs against a real SQL Server database built from the migrations;
- **[L]** a live run against the real Kestrel server over real HTTP and WebSockets, using a throwaway database that was dropped afterwards;
- **[B]** a check in the browser (UI → API → database);
- **[DB]** a direct SQL query;
- **[C]** a code inspection only.

Nothing was tested with mock data on the server side. The frontend unit tests do mock `fetch`; the server behaviour behind them is covered by [T] and [L]. Your production database `Eva_Transport_API` was only **read** during this verification.

---

## 1. Verified features

### Authentication & accounts
| Feature | Evidence |
|---|---|
| Login with valid / invalid / unknown credentials, lockout configured | [T] [L] [B] |
| No public registration: the API exposes no register or sign-up route (106 operations checked from `swagger.json`); the UI has no sign-up | [L] [T] |
| Refresh token rotation; a replayed old token revokes the whole session; only a hash is stored in the database | [T] [L] |
| Logout and logout-all revoke refresh tokens | [T] [L] |
| Forgot / reset password through the emailed link (`.eml` file provider); the old password and old access tokens are rejected afterwards; no account enumeration | [T] [L] |
| Change password invalidates older tokens | [T] |
| Invitation workflow (admin creates the account → email → set password → login); the link is single-use; a resend revokes the old link | [T] [L] [B] |
| **Invitation expiration**: an expired link is rejected on validate and accept, login is impossible, and a resent link works | [T] *(new test)* |
| **Deleted user**: the token is rejected immediately (401), refresh and login fail, and the user, role and refresh-token rows are gone from the database | [T] [L] *(new)* |
| Deactivated user is locked out; reactivation restores access | [T] |
| Tokens with `alg:none` or the wrong signing key are rejected | [T] *(new)* |
| One-time initial admin setup, protected by a token; refused (409) once an admin exists | [T] [L] |

### Roles & company isolation
| Check | Evidence |
|---|---|
| Write-permission matrix. Supervisor: may manage employees and trips; may not manage fleet, drivers, users or companies. Bus driver, truck driver and employee: may not manage anything or broadcast | [T] *(new)* |
| Role-specific reads (for example: employee cannot read buses; bus driver cannot read trucks or the truck dashboard; supervisor cannot read system status) | [T] *(new)* |
| **Every non-admin role** (Supervisor, BusDriver, TruckDriver, Employee) of company A tried 14 detail endpoints of company B. Every response was 403 or 404, never 200 | [T] *(new)* |
| 8 list endpoints, the map, and the contact list never return company B records to company A users | [T] *(new)* |
| Writes against company B (update an employee, change trip status, post GPS, post a message) are refused for every role | [T] *(new)* |
| GPS updates are not pushed to another company's supervisor over SignalR; another company cannot download an attachment or post into a conversation over the hub | [L] |
| Admin is global by design | [C] |

### CRUD persistence (each change checked with direct database reads)
Companies, employees, buses (including the bus–driver join rows), trucks, bus drivers, truck drivers, bus trips (employee rows, pickup order, update, delete), maintenance work orders (create/update/delete, completion time, creator), reports with history rows, users (stored as a password hash, email confirmed, linked record), notifications, and deleting vehicles and employees. [T] *(new test `All_crud_operations_persist_in_sql_server`)* plus the existing CRUD, search, sort and pagination tests [T].

### Operations, end to end
| Flow | Evidence |
|---|---|
| Trip assignment: driver and employee receive the notification **live** | [L] [T] |
| Trip status workflow (start / delay / complete; drivers cannot cancel; invalid transitions are rejected); the supervisor is notified live | [L] [T] [B] |
| GPS fix: stored in the database, linked to the running trip, pushed live to the supervisor and the passenger; the map shows the last position; non-drivers and unassigned drivers are refused | [L] [T] [B] |
| SignalR messaging over WebSockets: delivered live, saved, unread count, read receipt pushed back; anonymous connections refused | [L] [T] [B] |
| Notifications: saved, unread counts, read / read-all | [L] [T] [B] |
| Report attachments: upload, authorised download (bytes identical, `attachment` disposition), random stored name, path segments stripped, file removed from disk on delete; oversized, mismatched-signature and spoofed WebP/WAV files rejected | [L] [T] *(new)* |
| A breakdown or maintenance report opens a linked work order and keeps its status in sync | [L] [T] |
| Company deletion removes all its data and leaves other companies intact | [T] |
| **Egypt business day.** Unit tests: winter (UTC+2) and summer daylight-saving (UTC+3) windows. Integration test: a trip at 00:01 Cairo time counts as "today" and one at 23:29 the previous day does not, in both dashboards and the stored `TripDate`. In the browser at 00:45 Cairo (22:45 UTC Friday), the chart correctly ended on **Sat** | [T] [B] *(new)* |

### Test results (final run)
| Suite | Result |
|---|---|
| Backend build (Debug) | ✅ 0 warnings, 0 errors |
| Backend production publish (`-c Release`) | ✅ — no secret values in the published `appsettings*.json` |
| EF model vs. migrations (`has-pending-model-changes`) | ✅ no drift |
| Backend tests | ✅ **35 / 35 passed**: 22 original + 13 new. Mutation check: disabling the new WebP check makes its test fail |
| Live end-to-end script (31 checks) | ✅ 30 passed. The 31st (rate limit with a spoofed `X-Forwarded-For`) was inconclusive from a loopback client — see §3 |
| Frontend type-check (`tsc`) | ✅ |
| ESLint | ✅ **0 errors**; 18 warnings, all `react-refresh/only-export-components` (only affects development hot-reload) |
| Frontend tests (Vitest) | ✅ **14 / 14** |
| Frontend production build | ✅ — the bundle contains no keys or tokens |

## 2. Failed tests and unresolved bugs

**No automated test is currently failing.**

Bugs and issues found and fixed during this verification:

| # | Issue | Fix |
|---|---|---|
| 1 | Dashboards used UTC days: in Egypt, trips between 00:00 and 02:00 (03:00 in summer) counted on the wrong day | New `BusinessClock` with `App:TimeZone = Africa/Cairo` (daylight-saving aware), used by both dashboards, the map and `TripDate` |
| 2 | `X-Forwarded-For` was trusted from **any** sender, so clients could spoof their IP to bypass per-IP rate limits | Only loopback and the proxies listed in `App:TrustedProxies` are trusted |
| 3 | WebP check accepted any RIFF file (for example WAV/AVI renamed to `.webp`) | Now also requires `WEBP` at byte offset 8 |
| 4 | JWT validation did not pin the signing algorithm | `ValidAlgorithms = HS256`, signed tokens and expiry required |
| 5 | SignalR connections stayed open after the access token expired | `CloseOnAuthenticationExpiration = true` |
| 6 | Login response time could reveal whether an email exists | A password hash is computed for unknown users too |
| 7 | Login rate limit of 10/min per IP would block staff sharing one office IP at shift change | Default raised to 30/min (configurable); per-account lockout stays in place |
| 8 | 5 ESLint errors (2 empty interfaces, 3 `as any` casts) plus 1 `require()` in `tailwind.config.ts` | Equivalent type aliases, typed translation keys, ES import. Production CSS size unchanged |
| 9 | `LiveMap` memo recomputed on every render (hooks warning) | Memoised `pickups` / `routes` |
| 10 | `Eva_Transport_API.http` still called the deleted WeatherForecast endpoint | Points to `/health` and `/api/setup/status` |
| 11 | Docs overstated or misstated counts (endpoints, auth endpoints, tests, rate limit) | Corrected (106 operations, 11 auth, 35 tests, 30/min) |

**Known open items (not bugs, but not resolved):**
- After a plain **logout**, the short-lived access token remains valid until it expires (≤ 15 min). It is only invalidated immediately on deactivation, password change/reset, role change or deletion. This is standard JWT behaviour and was left as designed.
- A **deactivated** user's already-open SignalR connection keeps receiving pushes until the token expires (≤ 15 min, now enforced by fix #5). Sending is blocked immediately.
- 18 dev-only ESLint warnings remain.
- TypeScript `strict` mode is off, as in the original project.

## 3. Security findings

| Area | Finding | Status |
|---|---|---|
| Secrets in source | No signing keys, passwords or tokens in source, configuration files, the published API or the frontend bundle. Dev secrets (`Jwt:SigningKey`, `Bootstrap:SetupToken`) are only in .NET user-secrets on this machine (values not printed) | ✅ |
| Test credentials | `Eva_Transport_API.Tests` contains a test-only signing key and setup token, used only for temporary test databases | Acceptable |
| Archived env | `Frontend/eva-fleet-navigator-main/_archive/supabase-scaffolding/old.env` holds the old Supabase *publishable* key (public by design; the app does not use it) | ⚠️ Recommend deleting `_archive/` |
| JWT | HS256 with a key ≥ 32 bytes (startup fails otherwise); issuer, audience, lifetime and algorithm validated; 30 s clock skew; 15-minute access tokens; refresh tokens in httpOnly cookies, rotated and hashed | ✅ [T] |
| Cookies | `Secure` is configured `false` only in `appsettings.Development.json` and is `true` by default. HTTPS deployment **not verified** (no TLS environment here) | ⚠️ Verify after deployment |
| CORS | Only configured origins; credentials only for them. Unknown origin gets no `Access-Control-Allow-Origin` | ✅ [L] |
| AllowedHosts | `"*"` in base `appsettings.json` (development). The production template restricts it | ⚠️ Set it in production |
| Rate limiting | 30 logins/min per IP → 429 verified from loopback [L]. Spoofed `X-Forwarded-For` no longer trusted: verified by configuration test [T] | ✅ / partial — see note below |
| Uploads | Allow-list (jpg/jpeg/png/webp/pdf); signature check (now including WebP); 10 MB limit; ≤ 10 files per report; stored outside the web root under random names; path traversal stripped; authorised download with `nosniff` and attachment disposition | ✅ [T] [L] |
| Error handling | RFC 7807; stack traces/details only in Development; failed requests logged without credentials or tokens | ✅ [C] [T] |
| Headers | `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`; HSTS outside Development | ✅ [L] (HSTS [C]) |
| Setup endpoint | Your production database currently has **no admin**, and your local user-secrets contain a setup token, so `/setup` is enabled when you run in Development. This is intended for first run: create the admin, then remove the token | ⚠️ Action for you |

**Note on the rate-limit spoof check:** a live test from a non-loopback client was not run. Binding the API to the LAN address was blocked by this environment's permission rules because it would expose the API on your network. Coverage is the configuration test plus the loopback live test. To confirm it yourself, call `/api/auth/login` 31 times from another machine with varying `X-Forwarded-For` headers; you should get 429.

## 4. Database and backup status

| Check | Result |
|---|---|
| Migration history in `Eva_Transport_API` | `20261113192738_FirstMig`, `20261127213305_IdentityAndOperations` (EF 11.0.0); matches `dotnet ef migrations list` |
| Database schema vs EF Core migrations | ✅ **Identical**: 263 columns, 57 foreign keys with delete rules, 99 indexes and the check constraint compared against a fresh database built only from the migrations (temporary DB dropped) |
| EF model vs snapshot | ✅ no pending model changes |
| Production data | Read only: 2 companies, 1 bus, 1 employee, 0 users. **No admin account exists yet** |
| Backup file | `C:\Program Files\Microsoft SQL Server\MSSQL16.MSSQLSERVER\MSSQL\Backup\Eva_Transport_API_pre_IdentityAndOperations.bak` – 5.07 MB, copy-only, with checksums, finished 2026-11-27 23:55:59. **Not modified or deleted** |
| Backup usable? | ✅ `RESTORE VERIFYONLY … WITH CHECKSUM`: valid. Test-restored into a temporary DB: the Companies, Buses and Employees row counts and row checksums equal the current production rows (the backup contains 1 migration, production has 2). Temporary DB dropped |
| Backup access | Only the SQL Server service account can read that folder; your Windows user gets "Access denied" | ⚠️ Recommend: `BACKUP DATABASE … TO DISK` into a folder you control, or copy as Administrator to off-machine storage |
| Destructive operations | None were run on `Eva_Transport_API` during verification. All temporary databases (`Eva_SchemaCheck`, `Eva_BackupCheck`, `Eva_Transport_API_Verify`, test DBs) were dropped; `SELECT name FROM sys.databases WHERE name LIKE 'Eva%'` now returns only `Eva_Transport_API` |
| Existing data issue | Bus #1 still has `Capacity = 2147483647` (legacy value, left untouched; editing it now requires 1–200) |

## 5. Remaining external configuration (what you need to provide)

| Item | Needed for | Where to put it |
|---|---|---|
| SMTP host, port, security mode, username, password, verified from-address | Real invitation, reset and status emails (until then they are saved as `.eml` files in `App_Data/emails`). **Real SMTP sending is not verified** | `Email__Provider=Smtp`, `Email__SmtpHost`, `Email__SmtpPort`, `Email__SmtpSecurity`, `Email__SmtpUser`, `Email__SmtpPassword`, `Email__FromAddress` (environment variables) |
| Production JWT signing key (≥ 32 random bytes) | Token signing | `Jwt__SigningKey` |
| HTTPS certificate / hosting and public URLs | Secure cookies, browser geolocation on phones, invitation links | Hosting; `App__FrontendBaseUrl`, `Cors__AllowedOrigins__0`, `AllowedHosts`, `App__TrustedProxies__0` (reverse-proxy IP) |
| SQL Server login for production | Database access without Windows auth | `ConnectionStrings__DefaultConnection` |
| Map tile provider + API key (MapTiler / Stadia / Thunderforest…) | OpenStreetMap's own tile server is fair-use only | `VITE_MAP_TILE_URL`, `VITE_MAP_ATTRIBUTION`, `VITE_MAP_DARK_FILTER` (at frontend build time) |
| Geocoding: identifying User-Agent and contact email, or a commercial / self-hosted Nominatim | Address search usage policy. **The live Nominatim call was not exercised in this verification** | `Geocoding__UserAgent`, `Geocoding__Email`, `Geocoding__BaseUrl` |
| One-time setup token | Creating the first admin (then remove it) | `Bootstrap__SetupToken` |
| Phones with HTTPS + location permission (or a tracker gateway) | Real GPS. Verified here with authenticated API calls; browser geolocation from a real phone was **not** tested (the browser pane denies location) | — |

Not verified because they need infrastructure that isn't available here: HTTPS/HSTS behaviour, real SMTP delivery, phone geolocation, multi-instance SignalR (needs Redis or Azure SignalR), and load/performance.

## 6. Run the system locally

Prerequisites: .NET SDK 11, Node 20+, SQL Server on `localhost` (Windows authentication).

```powershell
# 1. Backend (first time: restore the EF tool; the database is already migrated)
cd "D:\Studing\Capstone\Project\Final result\Eva-Transport\Backend"
dotnet tool restore
dotnet tool run dotnet-ef migrations list --project Eva_Transport_API
cd Eva_Transport_API
dotnet run --launch-profile http
# → http://localhost:5017  (Swagger: /swagger, health: /health)
```

```powershell
# 2. Frontend (second terminal)
cd "D:\Studing\Capstone\Project\Final result\Eva-Transport\Frontend\eva-fleet-navigator-main"
npm install
npm run dev
# → http://localhost:8080  (proxies /api and /hubs to :5017)
```

```powershell
# 3. First run only: create the administrator
#    Open http://localhost:8080/setup and enter the setup token stored in user-secrets.
#    To see it locally:  cd Backend\Eva_Transport_API; dotnet user-secrets list
#    Afterwards remove it:  dotnet user-secrets remove "Bootstrap:SetupToken"
```

```powershell
# 4. Verification commands
cd "D:\Studing\Capstone\Project\Final result\Eva-Transport\Backend"
dotnet test                                                            # 35 tests, temporary DB
cd Eva_Transport_API; dotnet tool run dotnet-ef migrations has-pending-model-changes
cd "D:\Studing\Capstone\Project\Final result\Eva-Transport\Frontend\eva-fleet-navigator-main"
npx tsc -p tsconfig.app.json --noEmit; npx eslint .; npm test; npm run build
```

Development emails (invitations, resets) appear as `.eml` files in `Backend\Eva_Transport_API\App_Data\emails`.
