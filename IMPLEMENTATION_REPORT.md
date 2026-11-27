# EVA Transport – Implementation Report

> **Superseded in part by `FINAL_VERIFICATION_REPORT.md` (2026-11-28)** – test counts, endpoint counts, lint status and fixes made during the final verification are recorded there.

Date: 2026-11-28. Companion documents: `PROJECT_AUDIT.md` (findings & decisions), `SETUP_GUIDE.md`, `API_DOCUMENTATION.md`.

**Status: substantially complete, not "100 %".** Everything below marked ✅ was built *and* verified by automated tests and/or a manual end-to-end run. Remaining limitations are listed honestly in §9.

## 1. Features implemented

### Backend (ASP.NET Core 11, EF Core 11, SQL Server)
- **Identity & security**: ASP.NET Core Identity (PBKDF2 hashing, lockout 5/15 min, unique email), JWT access tokens (15 min, in-memory on the client), opaque refresh tokens (hashed, httpOnly cookie, rotation, reuse detection → revoke all), logout / logout-all, forgot/reset/change password, security-stamp + active check on every request (deactivation/password change take effect within ~30 s), fallback "authenticated" policy on every endpoint, role checks on every action, company-level isolation in every service, rate limiting (auth, refresh, GPS, geocoding), CORS allow-list, RFC 7807 errors without stack traces, security headers, HSTS, forwarded headers.
- **No public sign-up**: admin creates accounts → invitation email with single-use, expiring, hashed token → user sets password (email confirmed) → sign-in. Resend/revoke, activate/deactivate, edit role/company/link, safe delete.
- **Initial admin setup**: one-time `/api/setup/admin`, protected by `Bootstrap:SetupToken`, disabled once an admin exists.
- **Email**: MailKit SMTP sender + File (`.eml`) sender for development; HTML templates with encoded content; no plaintext passwords ever sent.
- **Business CRUD** with search, filters, whitelisted sorting and pagination: companies (transactional full delete), employees (pickup coordinates), buses & trucks (driver assignment, capacity rules, unique plates, last GPS), bus & truck drivers (unique licence), bus trips (employees with pickup order/status, overlap & capacity checks, status workflow), truck trips (deliveries), maintenance work orders.
- **Reports**: 7 types, priority, status workflow, assignment, comments, full history, attachments (allow-list + magic-byte check + size/count limits + storage outside web root + authorised download), statistics, automatic maintenance work order with status sync.
- **Notifications**: persisted, real-time push, list/unread/read/read-all/delete, broadcast; generated for assignments, trip changes, reports, maintenance, messages (de-duplicated), account events.
- **Messaging**: 1:1 (reused) and group conversations, company isolation, persisted history, unread counters, read receipts, REST + SignalR send.
- **GPS**: driver-device location ingestion with assignment checks, last-known position on vehicles, history per vehicle/trip, real-time broadcast to authorised viewers only, map endpoint with planned routes (start → pickups → destination), actual trails, pickups, "no GPS" counts.
- **Geocoding** proxy (Nominatim) with caching and 1 req/s throttle.
- **Dashboards**: manager analytics (on-time rate, average duration, 7-day series, fleet/people/report counters), bus-driver, truck-driver, employee, system status.
- **SignalR hub** `/hubs/eva` with JWT auth, reconnect-friendly, company tracking groups.

### Frontend (React 18 + Vite + TS, original design kept)
- Central API client (`src/lib/api.ts`): configurable base URL, in-memory token, single-flight refresh on 401, ProblemDetails → `ApiError`, secure downloads.
- Real `AuthContext` (session restore from cookie, login/logout, role from the server); old localStorage/UUID simulation removed; protected routes + role routing; new `/supervisor` portal.
- Login: real sign-in, inline forgot-password, no "Create account", "first run" setup link. New pages: accept invitation, reset password, initial setup.
- Admin/Supervisor portal: dashboard (real stats, map, activity, quick actions incl. broadcast), Users (invite/resend/activate/deactivate), Companies, Employees (with address search → coordinates), Fleet, Drivers, Trips (bus/truck, status actions), Reports (filters, detail, assign, status, resolve, comments, attachments), Maintenance, Analytics, Messages, Notifications, Settings (system status).
- Bus driver: assigned bus, current/upcoming trips, pickup list with Picked up/Absent/Dropped off, status updates (on time/delayed/blocked/traffic/breakdown → real report), complete trip, GPS sharing, reports, messages.
- Truck driver: deliveries with start/delay/complete, planned distance, GPS sharing, reports, messages.
- Employee: next bus/ETA/stop from real data, bus live position, quick messages that really message the driver, notifications, requests/reports with attachments.
- Map: real tiles, real markers only, live updates, planned vs actual path, pickups, stale/unavailable indicators, last update time.
- Notifications dropdown & activity feed from the API + live toasts; profile page with real data, edit and change password.
- English/Arabic translations for all new UI; loading/error/empty states everywhere.

## 2. Files

**Backend – created**: `Models/Enums.cs`, `Models/Identity/ApplicationUser.cs` (+RefreshToken, AccountInvitation), `Models/Messaging/Conversation.cs` (+Participant, Message, Notification), `Models/Reports/Report.cs` (+ReportHistory, Attachment), `Models/Tracking/VehicleLocation.cs`, `Configurations/IdentityConfig.cs`, `MessagingConfig.cs`, `ReportConfig.cs`, `DTOs/*` (7 files), `Infrastructure/*` (Exceptions/GlobalExceptionHandler, Paging, CurrentUser, Options), `Services/*` (Auth, User/Setup, Token, Email, Notification, Company/Employee, Fleet (vehicles+drivers), Trip, Report/Maintenance, FileStorage, Messaging, Location/Geocoding, Dashboard), `Hubs/EvaHub.cs`, `Controllers/AuthController.cs`, `ManagementControllers.cs`, `OperationsControllers.cs`, `Data/20261127213305_IdentityAndOperations(.Designer).cs`, `Eva_Transport_API.Tests/*`, `dotnet-tools.json`, `.gitignore`, `.env.example`, `appsettings.Production.example.json`.
**Backend – modified**: all existing models & configurations (extended, names/tables kept), `AppDbContext.cs` (IdentityDbContext, new sets, UTC converter), `Program.cs`, `appsettings*.json`, `.csproj` (Identity, JwtBearer, MailKit, user-secrets id), `.slnx` (test project), baseline migration renamed to the applied ID `20261113192738_FirstMig` with live-DB FK rules, model snapshot.
**Backend – removed**: `WeatherForecast.cs`, `WeatherForecastController.cs` (template), `TruckDriverConfig.cs`/`TruckTripConfig.cs`/`TruckMaintenanceRequestConfig.cs` (merged into the bus equivalents).

**Frontend – created**: `src/lib/{api,types,realtime,format}.ts`, `src/i18n/extra.ts`, `src/components/{RealtimeBridge,LocationSharing,MessagesPanel}.tsx`, `src/components/common/{DataState,EntityManager}.tsx`, `src/components/admin/ManagementPanels.tsx`, `src/components/reports/Reports.tsx`, `src/pages/AuthPages.tsx`, `src/test/{api.test.ts,app.test.tsx}`, `.env.example`.
**Frontend – modified**: `App.tsx`, `contexts/AuthContext.tsx`, `contexts/LanguageContext.tsx` (merge), `pages/{LoginPage,AdminDashboard,BusDriverDashboard,TruckDriverDashboard,WorkerDashboard,ProfilePage}.tsx`, `components/{DashboardLayout,LiveMap,QuickMessage,ActivityFeed,NotificationDropdown}.tsx`, `index.css` (map dark filter), `vite.config.ts` (dev proxy), `vite-env.d.ts`, `.env`, `.gitignore`, `package.json` (+`@microsoft/signalr`, −`@supabase/supabase-js`).
**Frontend – archived**: unused Lovable/Supabase scaffolding moved to `_archive/supabase-scaffolding/` (not imported anywhere; removed from the build).

## 3. Database changes (`IdentityAndOperations`)
- **New tables**: AspNetUsers/Roles/UserRoles/Claims/Logins/Tokens/RoleClaims, RefreshTokens, AccountInvitations, Conversations, ConversationParticipants, Messages, Notifications, Reports, ReportHistory, Attachments, VehicleLocations.
- **New columns**: Companies (Email, IsActive, CreatedAt); Employees (PickupLatitude/Longitude, Email, Department, IsActive); Buses/Trucks (Model, Last* GPS); BusDrivers/TruckDrivers (CompanyId FK, Email); BusTrips (TripStatus, BusDriverId, route/start/destination + coordinates, actual times, StatusNote, CreatedAt); TruckTrips (TripStatus, TruckDriverId, cargo, origin/destination + coordinates, actual times, StatusNote, CreatedAt); BusTripEmployee (PickupStatus, PickupOrder, PickedUpAt); BusReports/TruckReports (MaintenanceStatus, Priority, ResolutionNotes, CompletedAt, ReportId, CreatedByUserId).
- **Widened**: phone columns 11→20, company name 50→100, issue description 200→1000.
- **Indexes/constraints**: unique Company.Name, Bus/Truck.PlateNumber, driver LicenseNumber, filtered unique user↔employee/driver links, refresh/invitation token hashes, attachment names; lookup indexes; coordinate check constraint.
- **Delete rules**: Company → children NO ACTION (transactional service delete); owned children cascade; all cross-links NO ACTION — no multiple-cascade-path errors.
- Verified: applied to the real DB after a backup; Up **and** Down rehearsed on a restored copy; existing rows preserved.

## 4. API endpoints created
106 OpenAPI operations (counted from the running server's swagger.json on 2026-11-28) + 1 SignalR hub: auth 11, setup 2, users 8, companies 5, employees 5, buses 5, trucks 5, bus-drivers 5, truck-drivers 5, maintenance 5 (route template shared by bus/truck), bus-trips 7, truck-trips 6, reports 12, notifications 6, conversations 8, locations 3, geocoding 2, dashboard 5, health 1. See `API_DOCUMENTATION.md`.

## 5. Tests executed (actual results)

| Suite | Command | Result |
|---|---|---|
| Backend build | `dotnet build` | ✅ 0 errors |
| Backend integration tests (real SQL Server DB created from the migrations, then dropped) | `dotnet test` | ✅ **22/22 passed** (≈ 20 s) |
| Migration drift | `dotnet ef migrations has-pending-model-changes` | ✅ none |
| Migration on copy of real DB (Up, data check, Down) | `dotnet ef database update` | ✅ Up OK, data preserved; Down OK after fixing scaffolded FK rules |
| Migration on real DB | after `BACKUP … COPY_ONLY` | ✅ applied, 2 companies / 1 bus / 1 employee intact |
| Frontend typecheck | `tsc -p tsconfig.app.json --noEmit` | ✅ 0 errors |
| Frontend build | `vite build` | ✅ |
| Frontend tests | `vitest run` | ✅ **14/14 passed** |
| ESLint | `eslint src --quiet` | ⚠️ 5 errors, all in untouched pre-existing files (`ui/command.tsx`, `ui/textarea.tsx`, `FeaturePage.tsx`) |

Backend tests cover: DB connection & migrations, no public registration, unauthenticated rejection, setup one-time/token, login valid/invalid, refresh rotation & reuse detection, logout, invitation workflow (no plaintext password, weak password rejected, single use), resend revokes old link, forgot/reset (no enumeration), change password & deactivation invalidate tokens, role enforcement & forged JWT, company isolation (read/write/trips/drivers/messaging/reports), CRUD with search/sort/paging/duplicates/validation, account-link rules, bus trip lifecycle (overlap, invalid times, driver restrictions, pickups, notifications, on-time stats), truck trip lifecycle, report workflow/history/maintenance sync/stats/filters, file upload validation & download authorisation, GPS authorisation/storage/map/history/isolation, SignalR messaging (real-time delivery, persistence, unread, read, non-participant & anonymous rejection), real-time location push, company deletion completeness.

Frontend tests cover: token header & credentials, refresh-and-retry, session loss, ProblemDetails/validation mapping, network errors, protected-route redirects, wrong-role redirect, login against the API with server role routing & error display, no sign-up UI, forgot-password flow, role-based navigation, role-based report types.

### Manual end-to-end run (browser → Vite → API → SQL Server, throwaway `Eva_Transport_API_E2E` DB, dropped afterwards)
✅ Setup page created admin · ✅ admin login → dashboard with real (zero) stats & live SignalR · ✅ company created in UI and listed back · ✅ user created in UI with linked driver record → invitation `.eml` → accept page → password set · ✅ driver login → dashboard shows assigned bus/trip/notification in local time · ✅ start trip · ✅ geolocation denial handled with a clear message · ✅ GPS fixes (driver token) moved the bus marker live, planned route + pickup + trail rendered on real OSM tiles · ✅ admin → driver message arrived live, reply from UI, read state + notification cleared, persisted in SQL · ✅ maintenance report submitted from the UI and listed.

Bugs found and fixed during verification: stale user-status cache after company deletion; hub methods lacked the caller identity; UTC timestamps serialised without `Z` (times shifted in browsers); React effect returning a Promise (Chromium `scrollIntoView`) crashed the chat thread; refresh promise cached one tick too long; scaffolded Down migration used the wrong FK rules; editing a trip from the list would have dropped its employees; the original CARTO tile URL now requires an API key (switched to OSM tiles).

## 6. Features verified
Authentication, no public registration, admin account creation + invitation, password setup/reset/change, roles & permissions, company isolation, CRUD, dashboards with real data, map with real data, GPS ingestion & live tracking (with a real authenticated source), persistent real-time messaging, report management, persistent real-time notifications, profiles — all verified by the tests/E2E above.

## 7. External credentials still required
- **SMTP** host/port/user/password/from-address (until then, emails go to `App_Data/emails` as `.eml`).
- **Production JWT signing key** and **setup token** (dev values exist only in local user-secrets).
- **SQL Server** production login.
- **Map tile provider** API key for production traffic (OSM's own tile server is fair-use only).
- Optional: commercial/self-hosted geocoder for heavy usage.

## 8. Hardware / GPS
No GPS hardware is required: drivers share location from their phone browser (HTTPS + permission). Dedicated trackers need a small gateway that signs in as the driver account and posts to `/api/locations` (not built). Tracking stops when the driver closes the page / the phone suspends the browser (a native app or PWA background mode would be needed for continuous background tracking).

## 9. Remaining limitations
- No background GPS when the browser tab is not active (web platform limitation).
- SignalR scale-out backplane (Redis/Azure SignalR) not configured – single API instance assumed.
- ~~"Today" computed in UTC~~ – fixed 2026-11-28: business days now use `App:TimeZone` (Africa/Cairo). See FINAL_VERIFICATION_REPORT.md.
- Admin is a global role; there is no per-company admin.
- No route optimisation / road-snapped routing: planned routes are straight lines between start, pickups and destination.
- No push notifications to phones (in-app + email-ready only); no SMS.
- Profile photo upload (camera button from the original design) was removed rather than faked.
- ESLint errors fixed 2026-11-28 (0 errors; 18 fast-refresh warnings remain). `strict` TypeScript mode is off (as in the original project).
- The existing bus row has `Capacity = 2147483647` (invalid legacy value, left untouched; edits now require 1–200).
- User deletion is blocked for accounts with history (by design – deactivate instead).
- Frontend tests are unit/component level; full browser E2E was performed manually, not automated (no Playwright suite).
