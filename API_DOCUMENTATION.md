# EVA Transport – API Documentation

Base URL: `http://localhost:5017` (dev). Interactive docs: `/swagger` (Development only).

## Conventions

- **Auth**: `Authorization: Bearer <accessToken>` on every endpoint except those marked *anonymous*. Unknown routes return 401 to anonymous callers.
- **Success**: the DTO itself, or `PagedResult<T>` = `{ items, page, pageSize, totalCount, totalPages }`.
- **Errors**: RFC 7807 `application/problem+json` `{ status, title, detail }`; validation errors also include `errors: { Field: [messages] }`. Codes: 400 validation/business rule, 401 not authenticated / bad credentials, 403 forbidden (role or other company), 404 not found (also used when a record is not visible to the caller), 409 conflict (duplicates, linked records), 413 too large, 429 rate limited.
- **List query parameters**: `page` (1…), `pageSize` (1–100, default 20), `search`, `sortBy`, `sortDir` (`asc`/`desc`) + filters listed per endpoint.
- **Enums** are strings. Dates are ISO-8601 UTC (`…Z`).
- **Company isolation**: Admin is global (may pass `companyId` filters). Every other role is restricted server-side to its own company; writing data for another company returns 403.

Roles: `Admin`, `Supervisor`, `BusDriver`, `TruckDriver`, `Employee`.

## Authentication — `/api/auth`

| Method | Path | Who | Body / notes |
|---|---|---|---|
| POST | `/login` | anonymous, rate-limited | `{ email, password }` → `AuthResponse { accessToken, expiresAt, user: MeDto }` + sets httpOnly `eva_refresh` cookie. Lockout after 5 failures (15 min). |
| POST | `/refresh` | anonymous (cookie) | Rotates the refresh token, returns a new `AuthResponse`. Non-browser clients may send `{ refreshToken }`. Re-use of an old token revokes all sessions. |
| POST | `/logout` | anonymous (cookie) | Revokes the current refresh token, clears the cookie. 204 |
| POST | `/logout-all` | any | Revokes every session of the user. 204 |
| POST | `/forgot-password` | anonymous, rate-limited | `{ email }` → always 202 (no account enumeration); emails a reset link. |
| POST | `/reset-password` | anonymous, rate-limited | `{ userId, token, newPassword }` → 204; revokes all sessions. |
| POST | `/change-password` | any | `{ currentPassword, newPassword }` → new `AuthResponse`; other sessions revoked. |
| POST | `/invitations/validate` | anonymous | `{ token }` → `{ fullName, email, role, companyName, expiresAt }` |
| POST | `/invitations/accept` | anonymous | `{ token, password }` → 204. Single use; confirms the email. |
| GET | `/me` | any | `MeDto` |
| PUT | `/me` | any | `{ fullName, phoneNumber }` |

Password policy: ≥ 8 chars, upper-case, lower-case, digit. **There is no registration endpoint.**

## Setup — `/api/setup`
| GET | `/status` | anonymous | `{ requiresSetup, setupEnabled }` |
|---|---|---|---|
| POST | `/admin` | anonymous, needs `Bootstrap:SetupToken` | `{ setupToken, fullName, email, password }` → 204. Only while no admin exists (else 409). |

## Users — `/api/users` (Admin)
| GET `/` | filters `companyId, role, isActive`; sort `name, email, createdAt, lastLoginAt` |
|---|---|
| GET `/{id}` | `UserDto` (includes `invitationPending`, `invitationExpiresAt`) |
| POST `/` | `{ fullName, email, role, companyId?, employeeId?, busDriverId?, truckDriverId?, phoneNumber? }` → 201. Creates the account **without a password** and emails an invitation. Rules: non-admin roles need a company; Employee→employeeId, BusDriver→busDriverId, TruckDriver→truckDriverId required, record must be in the same company and not linked to another account. |
| PUT `/{id}` | same fields minus email; role/company/link changes revoke the user's sessions |
| POST `/{id}/activate`, `/{id}/deactivate` | deactivation revokes sessions immediately |
| POST `/{id}/resend-invitation` | revokes the previous link |
| DELETE `/{id}` | 409 if the account has history (deactivate instead) |

## Companies — `/api/companies`
GET list/detail: everyone (non-admins only see their own company). POST/PUT/DELETE: Admin. `{ name, address, phone, email?, isActive }`. Name is unique. **DELETE removes the company and all its data** (fleet, drivers, employees, trips, GPS history, reports, attachments, maintenance, conversations, accounts) in one transaction.

## Employees — `/api/employees`
GET: Admin, Supervisor (company), BusDriver (employees on their trips), Employee (self). POST/PUT/DELETE: Admin, Supervisor.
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
| POST `/`, PUT `/{id}` | Admin/Supervisor. `{ busId, busDriverId?, startTime, endTime, routeName?, startLocationName?, startLatitude?, startLongitude?, destinationName?, destinationLatitude?, destinationLongitude?, employeeIds: [] (pickup order) }`. Validates company, active bus/driver, capacity, ≤ 24 h, no overlapping trip for bus or driver (409). Notifies driver and employees. |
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
`GET /manager?companyId=` (Admin/Supervisor) – counts, trips today/in progress, on-time rate (completed ≤ 10 min after scheduled end, last 30 days), average trip minutes, last 7 days. `GET /bus-driver`, `GET /truck-driver`, `GET /employee` (role-specific). `GET /system-status` (Admin).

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
