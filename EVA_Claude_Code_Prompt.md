# Prompt for Claude Code — EVA Transport: real GPS demos, fix feature links, cleanup

You are working in the EVA Transport repo (React + Vite + TS frontend in `Frontend/eva-fleet-navigator-main`, ASP.NET Core API in `Backend/`). The backend and dashboards are in good shape; this task is mostly about the **public pages** (landing `/`, role intro `/intro`, feature pages `/feature/:id`) plus a list of smaller bugs. Do NOT change backend behaviour unless a step says so. Keep all UI text bilingual (EN + AR) through `LanguageContext` / `src/i18n/extra.ts` — no hard-coded English strings.

**Start with Part 0. It is the owner's top priority and it overrides anything in later parts that conflicts with it.**

---

## Part 0 — Accounts, roles, login and per-role pages (do this FIRST)

### 0.1 Landing page
- Remove the **"Dashboard"** button in the landing header (`Index.tsx`, the `{user && (<button … navigate("/dashboard")>)}` block).
- Remove the **Supervisor/Admin role card** from "Select Your Role". The landing page shows only **Worker, Bus Driver, Truck Driver**. Remove the admin intro page (`/intro/admin`) and the admin rows in the Part 1 table and Part 2.5. The admin signs in from the normal login page with email + password only. Nothing on the public pages mentions admin/supervisor.

### 0.2 Bug: "Skip registration — go straight to login" and every role card open the Admin dashboard
Root cause: on load, `AuthContext` restores the session from the refresh cookie, so the owner is still signed in as Admin. `LoginPage` then does `if (user) return <Navigate to={roleHome[user.role]} />`, so `/login` jumps straight to `/admin`. The role cards go `/intro` → `/login` → same redirect, so worker, bus driver and truck driver all land on Admin.
Fix:
- `/login` must **always show the login form**. If a session already exists, show a small card above the form: "You are signed in as {name} ({role}). [Continue to my dashboard] [Sign out and use another account]". No automatic redirect.
- After a login, the dashboard is chosen **only from the role stored on the server** for that email. The role card the visitor clicked on the landing page means nothing for authorisation. Signing in as a bus driver opens `/bus-driver`, truck driver opens `/truck-driver`, employee opens `/worker`, admin opens `/admin`.
- Add tests: with an existing admin session, visiting `/login` shows the form, and logging in as each of the 4 roles navigates to that role's page.

### 0.3 Roles: only 4 roles in the UI — Admin, Bus Driver, Truck Driver, Employee
- "Administrator" and "Supervisor" are the same thing for the owner. Remove **Supervisor** from every role list, filter, label and the landing page (`API_ROLES` in `types.ts`, `UsersPanel`, broadcast dialog, `roleConfig`, the `/supervisor` route). Admin keeps full access.
- Backend: stop allowing new Supervisor accounts (validation error). Do **not** silently change existing data: run a query, tell me how many Supervisor users exist, and wait for my OK before converting them to Admin with a migration/script. *(Checked 2026-11-28: the real database has 0 Supervisor users, so nothing needs converting.)*

### 0.4 Admin creates accounts with email + password directly (no invitation email)
Today the admin "invites" a user. The account gets no password until the person opens an emailed link, and email isn't configured, so in practice accounts can't be used. Also the user account and the Employee/Driver record are created separately and then linked. Change it:

**Users → "Create account"** form:
1. **Role** (first field): Admin / Bus Driver / Truck Driver / Employee.
2. Common fields: full name, phone, **email (the login)**, **password** + confirm. Add a "show password" toggle and a "generate strong password" button. Use the existing Identity password policy and show its rules under the field.
3. Then the fields for the chosen role appear:
   - **Employee:** company, department/job, pickup location (address search **and** pick-on-map pin → lat/lng), active.
   - **Bus Driver:** company, license type, license number, **assigned bus** (select from that company's active buses; show which are already taken), active.
   - **Truck Driver:** company, license type, license number, **assigned truck** (same), active.
   - **Admin:** nothing extra.
4. On save, the backend creates **in one database transaction**: the Identity user (email confirmed, password hashed, role) + the matching Employee / BusDriver / TruckDriver record linked to it + the vehicle assignment. If any part fails, nothing is saved. A duplicate email gives a clear field error.
5. Success dialog: "Account created. Give these login details to {name}: Email … / Password …" with a copy button. The password is shown only this once and is never stored or logged in plain text.

**Employees → "Add"** and **Drivers → Bus drivers / Truck drivers → "Add"** use **the same backend service**, so they also create the login account:
- Employee "Add": the current employee fields + email + password.
- Bus/Truck driver "Add": the current fields (name, license type, license number, phone…) + **which bus / which truck they drive** + email + password.
- Editing an employee/driver (admin only) can change all fields, the assigned vehicle and the email, and has a **"Reset password"** action (admin types or generates a new one; the old sessions are revoked).
- Deactivating an employee/driver also deactivates their login. Deleting asks for confirmation and explains what is deleted.
- Remove the old "link to existing record" selects (`employeeId`, `busDriverId`, `truckDriverId`) and the invitation UI ("resend invitation", "pending" badge) from the Users panel. Keep the invitation code on the backend only if something else needs it. Otherwise remove it and its tests. **Keep the `AccountInvitations` table** (no destructive migration).
- **Owner decisions (2026-11-28):**
  - Every **new** employee must have a login (email + password required). Existing employees without one (e.g. Mina Salib) stay as they are and get a **"Create login"** button in the Employees list.
  - **One vehicle per driver and one driver per vehicle.** If the admin picks a vehicle that is already assigned, ask "This vehicle is assigned to X. Move it to this driver?" and reassign only if confirmed.
  - Non-admins created with a password set by the admin **must change it at first login**. This is the only exception to the read-only profile (0.5): the user sets a new password once, then everything stays read-only.
  - Test accounts and sample data go into a separate database `Eva_Transport_API_Dev`, never into the real `Eva_Transport_API`.
- Backend tests: creating each of the 4 roles with a password lets that person log in immediately and lands on the right dashboard; the transaction rolls back on failure; non-admins get 403.

### 0.5 Profile is read-only for everyone except Admin
- `ProfilePage` for Employee / Bus Driver / Truck Driver: show their personal info (name, email, phone, role, company, and per role: pickup location / license + assigned vehicle) as **read-only** text, with a note "Only the administrator can change these details." Remove the edit form and the change-password form for these roles.
- Backend: `PUT /api/auth/me` and `POST /api/auth/change-password` return 403 for non-admin roles. Admin keeps both.
- Hide "Forgot password" on the login page, or show "Ask your administrator to reset your password", because email isn't configured.

### 0.6 Reports go from users/drivers to the Admin
- Employees, bus drivers and truck drivers **send** reports (problems, breakdowns, requests) from their own page. Each sees only their own reports and their status.
- The Admin sees **all** reports in Reports, gets a notification + toast when a new one arrives, can change status and reply, and the sender gets notified of the update. Verify this end-to-end for all 3 sender roles and fix whatever doesn't work.

### 0.7 Logout confirmation
- Clicking Logout (sidebar, and anywhere else) opens a confirmation dialog: "Are you sure you want to sign out?" / "هل أنت متأكد أنك تريد تسجيل الخروج؟" with **Cancel** and **Sign out**. Only "Sign out" logs out.

### 0.8 Each role sees only its own page and what matters to it
Check and fix every role end-to-end (log in as each):
- **Employee (`/worker`):** next trip (bus plate, driver name + phone, departure time, pickup point), map with *their* bus and *their* stop, quick messages to the driver, notifications, send report, read-only profile.
- **Bus driver (`/bus-driver`):** assigned bus, today's trip, ordered list of workers to pick up (picked up / absent), trip status buttons, GPS sharing, map, messages, send report, read-only profile.
- **Truck driver (`/truck-driver`):** assigned truck, today's deliveries with cargo + destination, status buttons, GPS sharing, map, messages, send report, read-only profile.
- **Admin (`/admin`):** everything (users/accounts, employees, fleet, drivers, trips, reports, maintenance, analytics, messages, notifications, settings).
- A user typing another role's URL is sent back to their own page (this already exists — keep it and test it).

When Part 0 is done, stop and give me: test accounts you created for each role (email + password), and the steps to try each one.

---

Work in this order, and after each part run `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npm test`, and `npm run build`. Fix anything you break.

---

> Note (aligned with Part 0, 2026-11-28): the public pages cover only **Worker, Bus Driver, Truck Driver**. There is no admin intro page, no admin feature pages, no invitations, and the app has **4 roles** (Admin, Bus Driver, Truck Driver, Employee). The parts below have been edited to match.

## Part 1 — Fix the feature cards that open the wrong page (bug)

Today `RoleIntroduction.tsx` uses `introFeatureRouteMap`, which sends every card to one of only 3 generic pages, and `FeaturePage` then shows the *target page's* title, not the clicked card's. Examples of what the user sees:
- Bus driver → "Worker Locations" opens "Live Bus Tracking"; "Pickup Schedules" opens "Smart Notifications".
- Truck → "Delivery Routes" opens "Optimized Routes" (a bus feature); "Traffic Reports" opens "Live Bus Tracking".
- Worker → "Routes & Arrivals" opens "Optimized Routes"; "Quick Messages" opens "Smart Notifications".
- Cards f4–f6 of every role have `cursor-pointer` but do nothing when clicked.

Fix:
1. Change the route to `/feature/:role/:featureId` with `:role` = `worker` | `bus-driver` | `truck-driver` (e.g. `/feature/bus-driver/worker-locations`) and keep `/feature/:id` working for the 4 landing-page features (`tracking`, `routing`, `analytics`, `alerts`). `/feature/admin/*` and `/intro/admin` must not exist (show "Feature not found" / redirect to `/`).
2. Create one registry `src/features/registry.ts`: for every one of the 18 role features (3 roles × 6) + 4 landing features → `{ slug, role, titleKey, descKey, icon, demo, bullets: TranslationKey[] }`. The page must render the **clicked feature's own** title, description and demo.
3. All 6 cards per role must be clickable, keyboard-accessible (`<button>` or `role="link"` + Enter/Space), and use `navigate(...)`.
4. `FeaturePage` back button: use `navigate(-1)` only if `window.history.state?.idx > 0`, otherwise go to `/intro/:role` (or `/`). "Feature not found" must be translated.
5. Make `/intro` survive a refresh: route `/intro/:role` (keep `/intro` redirecting to `/` if no role). `pendingRole` in memory is lost on reload today.
6. Add a unit test that loops the registry and asserts every card navigates to a page whose `<h1>` equals that card's title.

Demo per feature (see Part 2 for the demo components):

| Role | Card | Slug | Demo |
|---|---|---|---|
| worker | Live Bus Tracking | live-bus-tracking | `ArrivalDemo` (your bus on the map) |
| worker | Routes & Arrivals | routes-arrivals | `ArrivalDemo` (ETA countdown to *your* stop) |
| worker | Quick Messages | quick-messages | `QuickMessageDemo` |
| worker | Nearby Stop Requests | stop-request | `StopRequestDemo` |
| worker | Smart Notifications | smart-notifications | `ArrivalDemo` + event timeline |
| worker | Report Problems | report-problems | `ReportFlowDemo` |
| bus-driver | Worker Locations | worker-locations | `PickupRunDemo` |
| bus-driver | Optimized Routes | planned-route | `PlannedVsActualDemo` |
| bus-driver | Pickup Schedules | pickup-schedule | `PickupRunDemo` with schedule list |
| bus-driver | Status Updates | bus-status | `StatusBroadcastDemo` |
| bus-driver | Team Communication | team-chat | `QuickMessageDemo` (driver side) |
| bus-driver | Turn-by-Turn Nav | navigation | `FollowModeDemo` |
| truck-driver | Delivery Routes | delivery-route | `DeliveryRunDemo` |
| truck-driver | Status Updates | checkpoint-status | `DeliveryRunDemo` (checkpoint buttons) |
| truck-driver | Traffic Reports | traffic-report | `ReportFlowDemo` (truck variant) |
| truck-driver | Office Communication | office-chat | `QuickMessageDemo` (truck ↔ office) |
| truck-driver | Cargo Tracking | cargo | `DeliveryRunDemo` + cargo card |
| truck-driver | Route Guidance | route-guidance | `FollowModeDemo` (truck) |

---

## Part 2 — Replace the fake "Live Preview" with a real-map GPS demo

Today the "Live Preview" sections (`MapVisualization` in `RoleIntroduction.tsx`, `MapDemo` / `RouteDemo` / `ChartDemo` / `AlertsDemo` in `FeaturePage.tsx`) are a dashed SVG curve on a grid with a 🚌 emoji sliding diagonally. They don't look like GPS. Replace them with demos on a **real Leaflet map** using the same tiles, dark filter and vehicle icons as the real dashboard map (`LiveMap.tsx`), so the preview looks like the real product.

### 2.1 Shared map pieces
- Move the DivIcons (`vehicleIcon`, `workerIcon`, `pointIcon`) and tile constants out of `LiveMap.tsx` into `src/components/map/mapTheme.ts`; `LiveMap` and the demos both import them. The vehicle icon gets a `heading` param and rotates (CSS `transform: rotate()`), with a small direction arrow.
- Lazy-load the demo map (`React.lazy`) so Leaflet isn't in the landing page's first bundle. Show a skeleton while it loads.

### 2.2 Realistic routes (no straight lines)
- Add `src/demo/routes/*.json`: 3 routes in Cairo that follow **real streets** (at least 80 points each), for example: Nasr City → Heliopolis (bus), Maadi → Smart Village (bus), 6th of October industrial zone → Ring Road warehouse (truck).
- Generate them once in development with a script `scripts/build-demo-routes.mjs` that calls OSRM (`https://router.project-osrm.org/route/v1/driving/{lng,lat;lng,lat;...}?overview=full&geometries=geojson`) and writes the JSON. The app must **never** call OSRM at runtime. If the network is unavailable, trace the points by hand along real roads and say so.
- Each route file includes named stops/checkpoints with coordinates that lie on the polyline.

### 2.3 Simulation engine — `src/demo/useSimulatedVehicle.ts`
- Input: a polyline, speed profile (km/h, with slow-downs near stops and random traffic dips), a loop flag.
- Uses `requestAnimationFrame` + haversine distance along the polyline to compute position, **bearing/heading**, current speed, distance remaining to each stop, and ETA = remaining distance ÷ smoothed speed.
- Emits a "GPS fix" every 1 s with tiny realistic jitter (±3–8 m) and an accuracy radius; the marker animates smoothly between fixes (no jumps).
- Dwell 3–5 s at each stop (doors open), then continue.
- Pauses when the map is off-screen (`IntersectionObserver`) or the tab is hidden; respects `prefers-reduced-motion` (then show static positions + a "Play" button).
- Pure functions (`positionAt`, `bearing`, `etaSeconds`) get unit tests.

### 2.4 What the demo shows on the map
- Planned route as a dashed line; the **actual trail** grows as a solid line behind the vehicle.
- A pulsing accuracy circle around the vehicle.
- Stops: grey = passed, yellow pulsing = next, white = later. Checkpoints for trucks light up green when reached.
- A floating HUD card (glass style used elsewhere): plate number, driver name, speed (km/h), "GPS fix 1 s ago" ticking, next stop + **ETA countdown** (mm:ss), progress bar.
- Controls: play/pause, 1×/4× speed, "Follow vehicle" toggle (camera follows and keeps the vehicle centred), recenter button, zoom +/−.
- A small, always-visible badge **"Demo — simulated data / عرض توضيحي — بيانات محاكاة"**. The real dashboards keep showing only real data.

### 2.5 Role-specific previews (the "Live Preview" section of `/intro/:role`)
- **Worker — "Watch Your Bus Arrive":** the map is centred on *your* stop (green person pin). The bus approaches along real streets; HUD shows "Arriving in 03:12" counting down; at 500 m a notification toast slides in ("Your bus is 2 minutes away"); on arrival the stop turns into "Picked up ✓". A side strip lists stops with times.
- **Bus driver — "Your Route, Your Dashboard":** driver's view in follow mode. Worker markers pop in along the route with names; a checklist on the side (Waiting / Picked up / Absent) ticks as the bus reaches each stop; progress "3/8 picked up". One worker sends "I'll be 2 min late" → chat bubble appears.
- **Truck driver — "Track Every Delivery":** truck moves origin → checkpoints → delivery; each checkpoint lights up with a timestamp; cargo card (reference, items, weight, status Loading → In transit → Delivered).


Replace the role demo descriptions (`role.*.demoDesc`) with text that matches what the demo actually shows.

### 2.6 Non-map demos
- `AnalyticsDemo` (landing feature `analytics` only): use `recharts` (already installed) — on-time rate line, trips per day bars, average trip minutes — with demo numbers and the Demo badge.
- `ReportFlowDemo`, `QuickMessageDemo`, `StatusBroadcastDemo`, `StopRequestDemo`: small scripted UI sequences in a phone frame (worker/driver) showing the action and where it lands on the other side (the admin/driver). All strings translated.
- (Admin demos `TeamManagementDemo`, `AlertCenterDemo`, `BroadcastDemo`, `ReassignDemo` are dropped: there are no admin public pages — Part 0.1.)

### 2.7 Quality bar
- Works in light + dark theme, EN + AR, mobile (360 px) to desktop. No layout shift when the map loads.
- Lighthouse performance on `/` must not get worse than now (lazy-load the maps, pause off-screen animation).
- No console errors; `ParticleField`/`FloatingShapes` must not cover the map or steal its pointer events.

---

## Part 3 — Make marketing copy honest (match what the product really does)

The backend has **no** route optimisation, no live-traffic feed, no turn-by-turn navigation and no real ETA calculation; GPS is posted at most every 10 s from the driver's browser. Update the copy (EN + AR):
- `feature.tracking.desc` "updated every second" → "updated live from the driver's phone".
- `feature.routing*`, `role.bus.f2*` "AI-optimized routes" → "planned routes with ordered pickup stops".
- `role.bus.f6*`, `role.truck.f6*` turn-by-turn / live traffic → "follow-the-bus map view" (or mark as "Coming soon" with a badge).
- Landing stats `99.9% / 50K+ / <2s / 30%` are invented. Replace with factual product facts (e.g. "4 roles", "EN / AR", "Live GPS", "Real-time chat") or remove the bar.
- Worker dashboard stat `worker.eta` currently shows the trip **start time**, not an ETA. Rename the label to "Departure" / "موعد التحرك" until a real ETA exists.

---

## Part 4 — Smaller bugs and gaps found in review

1. `LiveMap.tsx` sets `zoomControl={false}` and adds nothing back → desktop users can't zoom without a scroll wheel. Add zoom +/− and a "fit all" / recenter button.
2. `LiveMap`: when a `location` SignalR event arrives, the marker teleports and the actual-path polyline does not grow until the next 60 s refetch. Append live points to the matching trip's `actualPath`, animate the marker between positions, and rotate it by `heading`.
3. `LiveMap`: add a "Follow" toggle for the worker (follow my bus) and the driver (follow me).
4. Hard-coded English sent to the server or shown in UI — move to translations: `"Road blocked"`, `"Heavy traffic"`, `"Breakdown"` notes and the breakdown report title/description in `BusDriverDashboard.tsx`; `"ETA:"` in `TruckDriverDashboard.tsx`; `aria-label="Logout"` / `"Menu"` in `DashboardLayout.tsx`; the strings inside `FeaturePage.tsx` demos.
5. Arabic is forced to `dir="ltr"` in `LanguageContext.tsx`. Switch to `dir="rtl"` for Arabic and fix the layout (sidebar side, icons/arrows that point left/right, `text-left` → `text-start`, `ml-auto` → `ms-auto`, the notification dropdown `right-0` → `end-0`). Test every page in Arabic.
6. Selects that load `pageSize: 100` (buses, drivers, employees in the trip forms in `ManagementPanels.tsx`) silently cut off after 100 records. Use a searchable combobox that queries the API (`search=`) instead.
7. Employee pickup location can only be set by address search. Add "pick on map" (click/drag a pin on a small Leaflet map) in the employee form, filling latitude/longitude.
8. `index.html`: remove the Lovable `og:image` / `twitter:site @Lovable` tags and the TODO comment; add a real OG image and `<html lang>` that follows the selected language. Remove the `lovable-tagger` dev dependency if unused.
9. Driver GPS sharing only works while the browser tab is open and the phone screen is on (`LocationSharing.tsx`). Show a clear warning to the driver ("Keep this page open while driving") and a Wake Lock (`navigator.wakeLock.request('screen')`) while sharing. Mention in the README that a native/PWA background tracker is needed for production.
10. Fix the 18 ESLint `react-refresh/only-export-components` warnings in our own files by moving non-component exports (hooks, constants, helper functions) to separate modules: `contexts/AuthContext.tsx`, `contexts/LanguageContext.tsx`, `contexts/ThemeContext.tsx`, `components/DashboardLayout.tsx`, `components/NotificationDropdown.tsx`, `components/common/DataState.tsx`, `components/common/EntityManager.tsx`, `components/reports/Reports.tsx`. Leave `components/ui/*` alone (those warnings stay).

## Part 4b — More copy/content bugs on the landing and intro pages

1. The "Live Preview" notification badge `intro.notification` ("Bus arriving in 2 min") is shown on **every** role, including the truck driver preview. Each role needs its own message (worker: bus arriving; bus driver: "Ahmed is waiting at Stop 2"; truck: "Checkpoint reached"). This goes away anyway with the new demos in Part 2, but make sure no role shows another role's message.
2. The bus-driver preview shows the same "Stop 1 / Stop 2 / Stop 3" markers as the worker preview. It should show worker markers with names and a pickup status (Part 2.5).
3. Benefit cards use made-up numbers: `role.worker.b1` "Save 30+ minutes daily", `role.bus.b1` "Reduce route time by 25%", `role.bus.b2` "Zero missed pickups", `role.truck.b1` "On-time delivery rate 98%+". Rewrite them as qualitative benefits without invented figures (EN + AR). (The `role.admin.*` keys are no longer shown on public pages.)
4. `intro.cta.desc` says "Sign in **or create your account**", but there is no public sign-up (the administrator creates every account — Part 0.4). Change to "Sign in with the account your administrator created for you." (+ AR). Same check for any other "register / sign up / invitation" wording.
5. (Replaced by Part 0.1: the Admin/Supervisor card is removed from the landing page.)
6. `role.worker.heroDesc` promises "exact arrival times", and `role.worker.f2.desc` / `role.worker.f5.desc` promise estimated arrival times and "approaching" alerts. The product doesn't compute ETA or send proximity alerts yet. Either soften the wording or implement a real ETA (remaining distance along the planned path ÷ recent average speed from `VehicleLocations`) plus a server notification when the bus is within ~1 km of the employee's pickup point. Tell me which one you did.
7. `role.worker.f4` "Nearby Stop Requests" (request the driver to stop at the nearest location) does not exist as a feature. It's only a quick-message text. Either label it as a quick message ("Ask the driver to stop") or build it: the employee shares their current location and the driver gets a pin on the map plus an accept/decline.
8. `role.truck.f6` says "GPS navigation optimized for truck-specific road restrictions" and `role.bus.f6` says "live traffic". Neither exists. Mark as "Coming soon" or reword (Part 3).

## Part 5 — Repo hygiene
- Add/extend `.gitignore` and remove from the repo/zip: `Backend/**/bin`, `Backend/**/obj`, `Backend/.vs`, `Frontend/**/node_modules`, `Frontend/**/dist`, `Frontend/**/_archive` (old Supabase scaffolding — delete if nothing imports it). *(Status 2026-11-28: all of these are already git-ignored and not committed; only the `_archive/` folder still exists on disk.)*
- Keep `.env.example`; make sure `.env` is git-ignored.

## Done means
- Every role card opens a page with its own title and a demo that matches it (unit test proves it).
- The three role "Live Preview" sections (worker, bus driver, truck driver) show a real map with a vehicle moving smoothly along real streets, heading rotation, trail, accuracy circle, ETA countdown and the Demo badge.
- tsc, lint (0 errors), tests and build all pass. Give me a short summary of what changed, plus screenshots (EN dark, AR light, mobile) of `/intro/worker`, `/intro/bus-driver` and `/feature/bus-driver/worker-locations`.
