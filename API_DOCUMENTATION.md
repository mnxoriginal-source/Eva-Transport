# EVA Transport – API Documentation

Base URL: `http://localhost:5017` (dev). Interactive docs: `/swagger` (Development only).

## Conventions

- **Auth**: `Authorization: Bearer <accessToken>` on every endpoint except those marked *anonymous*. Unknown routes return 401 to anonymous callers.
- **Success**: the DTO itself, or `PagedResult<T>` = `{ items, page, pageSize, totalCount, totalPages }`.
- **Errors**: RFC 7807 `application/problem+json` `{ status, title, detail }`; validation errors also include `errors: { Field: [messages] }`. Codes: 400 validation/business rule, 401 not authenticated / bad credentials, 403 forbidden (role or other company), 404 not found (also used when a record is not visible to the caller), 409 conflict (duplicates, linked records), 413 too large, 429 rate limited.
- **List query parameters**: `page` (1…), `pageSize` (1–100, default 20), `search`, `sortBy`, `sortDir` (`asc`/`desc`) + filters listed per endpoint.
- **Enums** are strings. Dates are ISO-8601 UTC (`…Z`).
- **Company isolation**: Admin is global (may pass `companyId` filters). Every other role is restricted server-side to its own company; writing data for another company returns 403.

Roles: `Admin`, `BusDriver`, `TruckDriver`, `Employee`. (`Supervisor` exists only for legacy accounts; it can no longer be created or assigned.)

**First-login gate**: accounts created or reset by the administrator carry the JWT claim `pwd_change=true`. While it is present every endpoint except `GET /api/auth/me`, `POST /api/auth/change-password`, `/login`, `/refresh`, `/logout`, `/logout-all` (and the SignalR hub) returns **403** with `{ "code": "password_change_required" }`.

## Authentication — `/api/auth`

| Method | Path | Who | Body / notes |
|---|---|---|---|
| POST | `/login` | anonymous, rate-limited | `{ email, password }` → `AuthResponse { accessToken, expiresAt, user: MeDto }` + sets httpOnly `eva_refresh` cookie. Lockout after 5 failures (15 min). |
| POST | `/refresh` | anonymous (cookie) | Rotates the refresh token, returns a new `AuthResponse`. Non-browser clients may send `{ refreshToken }`. Re-use of an old token revokes all sessions. |
| POST | `/logout` | anonymous (cookie) | Revokes the current refresh token, clears the cookie. 204 |
| POST | `/logout-all` | any | Revokes every session of the user. 204 |
| POST | `/forgot-password` | anonymous, rate-limited | `{ email }` → always 202 (no account enumeration); emails a reset link. Not offered in the UI while email is not configured – the administrator resets passwords. |
| POST | `/reset-password` | anonymous, rate-limited | `{ userId, token, newPassword }` → 204; revokes all sessions. |
| POST | `/change-password` | Admin; other roles only while they must change the administrator's password | `{ currentPassword, newPassword }` → new `AuthResponse` (claim removed); other sessions revoked. The new password must differ from the current one. Otherwise 403. |
| GET | `/me` | any | `MeDto` (includes `mustChangePassword`) |
| PUT | `/me` | Admin only (others 403 – profiles are read-only) | `{ fullName, phoneNumber }` |

Password policy: ≥ 8 chars, upper-case, lower-case, digit. **There is no registration endpoint.**

## Setup — `/api/setup`
| GET | `/status` | anonymous | `{ requiresSetup, setupEnabled }` |
|---|---|---|---|
| POST | `/admin` | anonymous, needs `Bootstrap:SetupToken` | `{ setupToken, fullName, email, password }` → 204. Only while no admin exists (else 409). |

## Users — `/api/users` (Admin)
| GET `/` | filters `companyId, role, isActive`; sort `name, email, createdAt, lastLoginAt` |
|---|---|
| GET `/{id}` | `AccountDto` – the login plus its employee/driver record and assigned vehicle |
| POST `/` | `AccountRequest { role, fullName, email, password, phoneNumber?, companyId?, isActive, department?, pickupLocation?, pickupLatitude?, pickupLongitude?, licenseType?, licenseNumber?, vehicleId?, reassignVehicle }` → 201 `AccountDto`. In **one transaction** creates the Identity user (email confirmed, password hashed, role), the Employee/BusDriver/TruckDriver record and the vehicle assignment. Non-admins must change the password at first sign-in. Duplicate email → 409 with `errors.Email`; duplicate licence → 409 with `errors.LicenseNumber`. Vehicle already driven by someone else → 409 `{ code: "vehicle_assigned", assignedTo }`; resend with `reassignVehicle: true` to move it. |
| PUT `/{id}` | same fields (password ignored, role cannot change); email change signs the user out everywhere |
| POST `/{id}/activate`, `/{id}/deactivate` | also (de)activates the employee/driver record; deactivation revokes sessions immediately |
| POST `/{id}/reset-password` | `{ newPassword }` → 204. Sessions revoked; non-admins must change it at next sign-in. |
| DELETE `/{id}` | removes the login **and** its record; 409 if the account has history (deactivate instead) |

Employees (`/api/employees`) and drivers (`/api/bus-drivers`, `/api/truck-drivers`) accept `email` + `password` on POST (required) and use the same service, so they create the login too. Drivers also accept `vehicleId` / `reassignVehicle`. `POST /{id}/login` `{ email, password }` gives an older record without a login one. Vehicle PUT/POST accept at most one `driverIds` entry and `reassignDriver`.

## Companies — `/api/companies`
GET list/detail: everyone (non-admins only see their own company). POST/PUT/DELETE: Admin. `{ name, address, phone, email?, isActive }`. Name is unique. **DELETE removes the company and all its data** (fleet, drivers, employees, trips, GPS history, reports, attachments, maintenance, conversations, accounts) in one transaction.

## Employees — `/api/employees`
GET: Admin, Supervisor (company), BusDriver (employees on their trips), Employee (self). POST/PUT/DELETE: Admin (they create/edit the login too).
Body: `{ name, phone, email?, department?, isActive, pickupLocation, pickupLatitude?, pickupLongitude?, companyId? }`. Filters: `companyId, isActive, department`. Delete returns 409 while an account is linked.

## Vehicles — `/api/buses`, `/api/trucks`
GET: Admin, Supervisor (company), the vehicle's drivers. POST/PUT/DELETE: Admin.
Body: `{ plateNumber, capacity, model?, isActive, companyId?, driverIds: [] }` (bus capacity 1–200 seats, truck 1–100000 kg; plate unique; drivers must be in the same company). Response includes drivers, last GPS fix and current trip.

## Drivers — `/api/bus-drivers`, `/api/truck-drivers`
GET: Admin, Supervisor, the driver themself. Write: Admin. `{ name, type, licenseNumber, phone, email?, isActive, companyId? }` (licence unique).

## Trips
### `/api/bus-trips`
| GET `/` | Admin, Supervisor, BusDriver (own), Employee (own). Filters `companyId, vehicleId, driverId, status, from, to`. |
|---|---|
| GET `/{id}` | includes employees with pickup status/order |
| POST `/`, PUT `/{id}` | Admin/Supervisor. `{ busId, busDriverId?, startTime, endTime, routeName?, startLocationName?, startLatitude?, startLongitude?, destinationName?, destinationLatitude?, destinationLongitude?, employeeIds: [] (pickup order) }`. Validates company, active bus/driver, capacity, ≤ 24 h, no overlapping trip for bus or driver (409). `busDriverId` must be the bus's assigned driver (or empty) – otherwise 400 with `errors.BusDriverId` naming the assigned driver. Truck trips: same rule for `truckDriverId` (`errors.TruckDriverId`). Notifies driver and employees. |
| GET `/{id}/eta` | Driver of the trip, its passengers (only their own stop) and managers. `{ status, lastFixAt, speedKmh, nextStopEmployeeId, stops: [{ employeeId, name, pickupLocation, pickupStatus, order, distanceMeters, etaSeconds }] }`. `status`: `Ok`, `WaitingForGps` (no fix or newest older than 2 min), `Stopped` (< 3 km/h), `NotRunning`. Numbers are only given when `Ok`. ETA = remaining distance along the planned path (through the waiting pickup points in order) ÷ average speed of the last fixes (≤ 3 min). Each GPS fix of a running trip also sends the employee `busApproaching` (~1 km) and `busArrived` (≤ 150 m), once each per trip. |
| PATCH `/{id}/status` | Admin/Supervisor or the assigned driver. `{ status, note? }`. Transitions: Scheduled→InProgress/Delayed/Cancelled; InProgress→Delayed/Completed/Cancelled; Delayed→InProgress/Completed/Cancelled. Drivers cannot cancel. Sets actual start/end. |
| PATCH `/{id}/employees/{employeeId}/pickup` | `{ status: Waiting|PickedUp|Absent|DroppedOff }` |
| DELETE `/{id}` | Admin/Supervisor |

### `/api/truck-trips`
Same pattern without employees: `{ truckId, truckDriverId?, startTime, endTime, cargoDescription?, originName?, originLatitude?, originLongitude?, destinationName?, destinationLatitude?, destinationLongitude? }`. Response has `reference` (`DEL-{id}`).

## Maintenance work orders — `/api/maintenance/{bus|truck}`
GET: managers + assigned drivers. POST (managers, assigned drivers): `{ vehicleId, issueDescription, priority }`. PUT/DELETE (managers): `{ issueDescription, priority, status: Pending|InProgress|Completed|Rejected, resolutionNotes? }`. Filters `companyId, vehicleId, status, priority`. Maintenance/breakdown **reports** create a linked work order automatically and keep it in sync.

## Reports — `/api/reports`
| GET `/` | managers: company; others: created by or assigned to them. Filters `companyId, type, status, priority, busId, truckId, assignedToMe, createdByMe, from, to`. |
|---|---|
| GET `/stats` | totals, by status/type/priority, average resolution hours |
| GET `/{id}` | `{ report, history[], attachments[] }` |
| POST `/` | any role. `{ type, title, description, priority, companyId? (admin), busId?, truckId?, busTripId?, truckTripId?, latitude?, longitude? }`. Types: BusMaintenance, TruckMaintenance, VehicleBreakdown, Accident, Incident, Operational, EmployeeRequest. Employees: EmployeeRequest/Incident/Operational only; drivers only for their own vehicles/trips. |
| PUT `/{id}` | creator while Open, or managers: `{ title, description, priority }` |
| POST `/{id}/assign` | managers: `{ assignedToUserId, note? }` |
| POST `/{id}/status` | managers (assignee may set InProgress/Resolved): `{ status, note?, resolutionDetails? }` – Resolved requires resolution details. Flow: Open→UnderReview/Assigned/InProgress/Resolved/Rejected → … Resolved→Closed/InProgress, Rejected→Closed/Open. |
| POST `/{id}/comments` | `{ note }` |
| DELETE `/{id}` | Admin |
| POST `/{id}/attachments` | multipart `file` (jpg/jpeg/png/webp/pdf, ≤ 10 MB, signature checked, ≤ 10 per report) |
| GET `/{id}/attachments/{attachmentId}` | authorised download |
| DELETE `/{id}/attachments/{attachmentId}` | uploader or manager |

Every change is recorded in the report history and notifies the creator/assignee/managers.

## Notifications — `/api/notifications`
GET `/` (`unreadOnly`), GET `/unread-count`, POST `/{id}/read`, POST `/read-all`, DELETE `/{id}`, POST `/broadcast` (Admin/Supervisor) `{ title, message, companyId?, role? }`. Types: Assignment, Report, ReportUpdate, Trip, Vehicle, Message, Account, System.

`NotificationDto` also has `textKey` and `textArgs` (object of strings): the template the server used and its values, e.g. `busTripStatus` with `{ id, plate, tripStatus, note }`. The app renders `nt.{textKey}.title/message` in the reader's language (statuses, report types and priorities are codes such as `Delayed`, `BusMaintenance`, `High`; `start` is an ISO UTC time). `title`/`message` stay in English as the fallback. Broadcasts and notifications created before this change have `textKey: null`.

## Messaging — `/api/conversations`
| GET `/` | conversations with participants, last message, unread count |
|---|---|
| GET `/contacts?search=` | users you may message (same company + system admins) |
| GET `/unread-count` | total unread messages |
| POST `/` | `{ participantUserIds: [], title?, message? }` – 1:1 is reused if it exists; >1 participant = group. All non-admin participants must share one company. |
| GET `/{id}/messages?beforeId=&take=` | history (chronological) |
| POST `/{id}/messages` | `{ content }` (1–2000 chars) |
| POST `/{id}/read` | marks read, emits `conversationRead` |

## Locations — `/api/locations`
| POST `/` | BusDriver/TruckDriver (rate-limited 120/min). `{ vehicleType: Bus|Truck, vehicleId, latitude, longitude, accuracyMeters?, speedKmh?, heading?, recordedAt? }`. Only for a vehicle the driver is assigned to (or drives on an active trip). Timestamp must be within the last 24 h and not in the future. Updates the vehicle's last position, links the fix to the running trip and broadcasts it. |
|---|---|
| GET `/map?companyId=` | `{ vehicles[], pickups[], routes[], vehiclesWithoutLocation }` scoped to the caller (managers: company; drivers: own vehicle/trip; employees: their trip's bus and their own pickup). |
| GET `/{bus|truck}/{id}/history?from=&to=&tripId=&take=` | managers + assigned drivers |

**GPS devices**: a tracker/gateway can authenticate as the driver account (`/api/auth/login`, then refresh) and call `POST /api/locations`.

## Geocoding — `/api/geocoding` (any signed-in user, 30/min)
`GET /search?q=` → `[{ displayName, latitude, longitude }]`; `GET /reverse?lat=&lng=`.

## Dashboards — `/api/dashboard`
`GET /manager?companyId=` (Admin/Supervisor) – counts, trips today/in progress, on-time rate (completed ≤ 10 min after scheduled end, last 30 days), average trip minutes, last 7 days. `GET /bus-driver`, `GET /truck-driver`, `GET /employee` (role-specific). `GET /system-status` (Admin; includes `databaseName`, `isDevDatabase`). `GET /database` (any signed-in user) → `{ isDevDatabase }` – true for `Eva_Transport_API_Dev` or any database name ending in `_Dev`; the UI shows a DEV DATABASE badge.

## Health
`GET /health` (anonymous) → `{ status: "Healthy" }` or 503.

## Real-time hub — `/hubs/eva` (SignalR, JWT via `access_token` query string)

Server → client events:
| Event | Payload |
|---|---|
| `message` | `MessageDto` – to every participant |
| `conversationRead` | `{ conversationId, userId, readAt }` |
| `notification` | `NotificationDto` – to the recipient |
| `location` | `VehicleLocationDto` – to company supervisors, all admins, the driver and employees on the trip |

Client → server methods: `SendMessage(conversationId, content)` → `MessageDto` (persisted first), `MarkConversationRead(conversationId)`.
