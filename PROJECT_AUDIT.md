# EVA Transport – Project Audit

Audit date: 2026-11-27. Both projects were inspected file by file before any change.

## 1. Workspace layout (verified)

| Item | Location |
|---|---|
| Workspace root | `Eva-Transport/` |
| Backend solution | `Backend/Eva_Transport_API.slnx` |
| Backend startup project | `Backend/Eva_Transport_API/Eva_Transport_API.csproj` (ASP.NET Core Web API, `net11.0`, SDK 11.0.100) |
| Frontend root | `Frontend/eva-fleet-navigator-main/` (Vite 5 + React 18 + TS + Tailwind + shadcn/ui) |
| Database | SQL Server, `localhost`, database `Eva_Transport_API` (exists, contains real rows) |

## 2. Existing architecture

### Backend (before changes)
- `Program.cs`: registers `AppDbContext` (SQL Server), controllers, OpenAPI, Swagger. `UseAuthorization()` without any authentication scheme.
- Models: `Company`, `Employee`, `Bus`, `BusDriver`, `BusTrip`, `BusMaintenanceRequest`, `Truck`, `TruckDriver`, `TruckTrip`, `TruckMaintenanceRequest`.
- Configurations: one `IEntityTypeConfiguration` per entity. **All relationship blocks are commented out** — relationships come purely from EF conventions.
- Controllers: only the template `WeatherForecastController`. **No business endpoints exist.**
- Migrations: `Data/20261113191935_first.cs` + snapshot.
- No Identity, no JWT, no DTOs, no services, no validation, no error handling, no CORS, no tests.

### Live database state (queried directly)
- `__EFMigrationsHistory` contains **`20261113192738_FirstMig`**, but the code contains **`20261113191935_first`**. Running `dotnet ef database update` as-is would try to re-create existing tables and fail.
- Live FK delete rules differ from the code migration: `Buses→Companies` and `Employees→Companies` are `NO ACTION` in the DB, but `CASCADE` in code. `Trucks→Companies` is `CASCADE` in both.
- Data: 2 companies, 1 bus (Capacity = 2147483647 – invalid value, left untouched), 1 employee. All other tables empty.

### Frontend (before changes)
- `AuthContext.tsx`: fake auth. `login()` creates `crypto.randomUUID()` user, stores it in `localStorage("eva-user")`, role chosen by the user on the landing page. No password check at all.
- `LoginPage.tsx`: 1.2 s `setTimeout` simulation, always succeeds; offers **public "Create account"** when the Admin role is picked; "Forgot password" button does nothing.
- `App.tsx`: `ProtectedRoute` checks only the localStorage user role – trivially bypassable (UI-only by nature).
- Dashboards (`AdminDashboard`, `BusDriverDashboard`, `TruckDriverDashboard`, `WorkerDashboard`): 100 % hardcoded arrays (users, reports, deliveries, workers, stats, weekly chart).
- `LiveMap.tsx`: mock buses/workers/route around Cairo; real Carto/OSM tiles.
- `QuickMessage.tsx`, status buttons: show fake `toast.success` without sending anything.
- `ActivityFeed.tsx`, `NotificationDropdown.tsx`: static arrays of translation keys.
- `ProfilePage.tsx`: hardcoded email/phone/national ID; "Save" shows fake success.
- Supabase: `src/integrations/supabase/*` is generated Lovable scaffolding; **`supabase` client is not imported anywhere**. `.env` contains a Lovable/Supabase publishable key. Not part of the target architecture (SQL Server + ASP.NET Core).
- No API client, no API base URL configuration, React Query provider present but unused.
- i18n: `LanguageContext` with English/Arabic dictionary (kept and extended).

## 3. Findings

### 3.1 Existing working functionality
- Backend compiles (16 nullable warnings). DB reachable. EF model maps to existing tables.
- Frontend builds and renders: landing page, role introduction, feature pages, theme toggle, language switch, dashboard shell, Leaflet map with real tiles.

### 3.2 Missing functionality
Authentication, authorization, users, roles, invitations, email, all CRUD endpoints, reports, notifications, messaging, GPS, real-time, file uploads, analytics, supervisor role/dashboard, profile API, tests, documentation.

### 3.3 Broken functionality
- Migration history drift (see §2) – any migration command fails.
- Frontend "Forgot password", "Add user", quick actions, report submit, status updates, profile save – no-ops or fake success.
- `DashboardRedirect` has no default branch (returns `undefined` for unknown role).

### 3.4 Mock data
All dashboards, map markers/routes, notifications, activity feed, profile fields, deliveries, workers list, analytics chart.

### 3.5 Fake authentication
`AuthContext` random UUID + localStorage; role chosen client-side; public registration for Admin.

### 3.6 Missing API endpoints
Everything except `/WeatherForecast`.

### 3.7 Missing database relationships / schema problems
- `BusDriver`/`TruckDriver` have **no `CompanyId`** → no company isolation possible for drivers.
- `BusTrip`/`TruckTrip` have **no driver**, no origin/destination, no coordinates, status is a `bool`.
- `TruckTrip` has no cargo/destination information although the UI shows deliveries.
- `Employee.PickupLocation` is text only – no coordinates.
- `BusTripEmployee` is an implicit join table – cannot store pickup status.
- Maintenance requests: `bool Status`, no creator, no priority, no resolution.
- No unique constraints (plate number, licence number, company name).
- No users, tokens, invitations, conversations, messages, notifications, reports, attachments, locations tables.

### 3.8 Incorrect business logic
- `Bus.Capacity` accepts any int (existing row = int.MaxValue).
- Vehicle/driver many-to-many has no rule that both belong to the same company.

### 3.9 Security vulnerabilities
- No authentication at all; every future endpoint would be public.
- Client-side role selection.
- Public admin sign-up.
- Supabase publishable key committed in `.env`.
- No CORS policy, no rate limiting, no exception handler (stack traces could leak in non-dev configs).

### 3.10 Missing validation
No DTOs → no input validation anywhere.

### 3.11 Frontend / backend inconsistencies
- Frontend roles `worker | bus-driver | truck-driver | admin`; backend needs `Employee | BusDriver | TruckDriver | Admin | Supervisor`. Supervisor missing in frontend.
- "Deliveries" in UI vs. `TruckTrip` without destination in backend.

### 3.12 Missing external integrations
SMTP email, geocoding (Nominatim), SignalR real-time, GPS source (browser Geolocation API from driver devices).

## 4. Architectural decisions

| # | Decision | Reason |
|---|---|---|
| D1 | Re-baseline existing migration to the ID actually applied (`20261113192738_FirstMig`) and make its FK rules match the live DB. New changes go in a new incremental migration. | Only way to migrate the existing DB without dropping it; keeps data. |
| D2 | `AppDbContext` becomes `IdentityDbContext<ApplicationUser>`; Identity tables added by the incremental migration. | Required ASP.NET Core Identity. |
| D3 | Company → children FKs are `NO ACTION`; company deletion is done by `CompanyDeletionService` in one transaction in dependency order. Owned children (trip→trip-employees, report→history/attachments, conversation→messages) cascade. | Avoids SQL Server multiple-cascade-path errors and accidental mass deletes. |
| D4 | One unified `Reports` table (type = BusMaintenance, TruckMaintenance, Breakdown, Accident, Incident, Operational, EmployeeRequest) with history and attachments. Existing `BusReports`/`TruckReports` (maintenance requests) are kept as maintenance work orders and get an optional link to the originating report; maintenance reports automatically create the work order. | Keeps the existing entities and adds the required report workflow without duplicating it. |
| D5 | `VehicleLocations` stores GPS points for buses and trucks, with optional trip FK – it serves both "vehicle locations" and "trip locations". Last known position is denormalised on `Buses`/`Trucks` for fast map queries. | One source of truth for history; fast map. |
| D6 | `BusTripEmployee` becomes an explicit join entity on the **same table and columns** plus `PickupStatus`. | Keeps data/table; adds required pickup status. |
| D7 | Services use `AppDbContext` directly (no extra repository layer) and manual DTO mapping (no AutoMapper). | DbContext is already a unit of work/repository; AutoMapper ≥ 15 requires a commercial licence key. |
| D8 | Admin is a global (system) role. Supervisor, drivers and employees must belong to a company; all their queries are filtered by company server-side. | Company isolation. |
| D9 | One SignalR hub (`/hubs/eva`) for messages, notifications and locations; users are addressed via `Clients.User(id)`. | Single connection per client. |
| D10 | Success responses return DTOs / `PagedResult<T>`; all errors return RFC 7807 `ProblemDetails`. | Consistent, standard API responses. |
| D11 | Unused Supabase scaffolding and committed key removed from the frontend; `VITE_API_BASE_URL` introduced. | Supabase is not part of the target architecture and was not used. |
| D12 | Initial administrator via one-time `POST /api/setup/admin`, enabled only while no admin exists and only with the `Bootstrap:SetupToken` secret from configuration. | No hardcoded admin credentials. |
| D13 | Email via MailKit SMTP; `File` provider (writes `.eml` files) for local development. | Works without credentials in dev; real SMTP in prod. |
| D14 | GPS source = browser Geolocation API on the driver's device (opt-in "Share location" switch), posted to the API and broadcast by SignalR. | Real data only; no invented positions. |

## 5. Feature checklist

Status updated 2026-11-28 after implementation: every item below is implemented and was verified by the backend integration tests (22/22), frontend tests (14/14) and a manual browser E2E run – evidence in `IMPLEMENTATION_REPORT.md` §5. Known limitations (background GPS, SignalR scale-out, UTC "today", etc.) are listed in `IMPLEMENTATION_REPORT.md` §9.

### Database
- [x] Baseline migration aligned with live DB
- [x] Identity tables (users, roles, claims, tokens)
- [x] Company/driver/vehicle/trip relationships with explicit Fluent API
- [x] Driver `CompanyId`, trip driver/route/status, employee pickup coordinates
- [x] Unique indexes (plate, licence, company name, linked-user ids)
- [x] RefreshTokens, AccountInvitations
- [x] Conversations, ConversationParticipants, Messages
- [x] Notifications
- [x] Reports, ReportHistory, Attachments
- [x] VehicleLocations (+ last-known position on vehicles)
- [x] Safe incremental migration, applied to the existing DB with data preserved

### Authentication & accounts
- [x] Identity with hashed passwords, lockout
- [x] Login / logout / JWT access token / refresh rotation + reuse detection + revocation
- [x] No public registration
- [x] Admin creates accounts → invitation email → set password
- [x] Invitation expiry, resend, revoke
- [x] Forgot / reset / change password
- [x] Email confirmation (by accepting the invitation)
- [x] Activate / deactivate accounts (deactivation revokes sessions)
- [x] Initial administrator setup

### Authorization
- [x] Roles Admin, Supervisor, BusDriver, TruckDriver, Employee
- [x] Server-side enforcement on every endpoint
- [x] Company-level isolation

### Business API (create/get/list/update/delete/search/filter/sort/paginate)
- [x] Companies (+ transactional delete)
- [x] Employees
- [x] Buses, Trucks (+ driver assignment)
- [x] Bus drivers, Truck drivers
- [x] Bus trips (+ employees, pickup status, status workflow)
- [x] Truck trips (status workflow)
- [x] Bus / Truck maintenance requests
- [x] Users
- [x] Reports (assign, review, status, resolve, close, history, attachments, statistics)
- [x] Notifications (list, unread count, read, read-all, real-time)
- [x] Messaging (1:1, group, history, unread, read receipts, real-time)
- [x] Locations (post GPS, latest, history, real-time)
- [x] Geocoding proxy
- [x] Dashboards / analytics per role

### Frontend
- [x] Central API client with token refresh
- [x] Real AuthContext, login, forgot/reset password, accept invitation, setup page
- [x] Public sign-up removed
- [x] Protected routes, role-based navigation, Supervisor dashboard
- [x] Admin: users, companies, fleet, drivers, employees, trips, reports, maintenance, analytics
- [x] Driver dashboards: assigned vehicle, trips, employees, status, reports, GPS sharing, messages
- [x] Employee dashboard: profile, transport, pickup, trips, messages, notifications, requests
- [x] Map with real data, no-GPS state, last-update time, history trail
- [x] Messaging UI with SignalR
- [x] Notifications dropdown + feed with SignalR
- [x] Profile from API (+ change password)

### Quality
- [x] Backend integration tests (SQL Server test DB, real migrations)
- [x] Frontend unit tests
- [x] Docs: SETUP_GUIDE, API_DOCUMENTATION, IMPLEMENTATION_REPORT, `.env.example`, config templates

## 6. Implementation plan (stages)
1. Fix migration baseline; extend models + Fluent API; Identity; migration; build.
2. Infrastructure: exceptions/ProblemDetails, current-user, JWT, CORS, rate limiting, email, SignalR.
3. Auth/account/invitation/setup endpoints.
4. Business CRUD services/controllers with company isolation.
5. Reports, attachments, notifications, messaging, locations, geocoding, dashboards.
6. Backend integration tests.
7. Frontend API client, auth, routing, pages, map, chat, notifications.
8. Frontend tests, builds, docs.

## 7. Issues discovered during implementation (all fixed)
- Scaffolded Down migration re-created the company FKs with CASCADE (rollback failed) → set to NO ACTION, rollback re-tested.
- DateTimes read from SQL Server had no UTC kind → serialised without `Z`; added a UTC value converter.
- The original CARTO tile URL now returns "API KEY REQUIRED" tiles → default switched to OpenStreetMap tiles (configurable).
- Supabase scaffolding was unused → archived under `Frontend/eva-fleet-navigator-main/_archive/`.
