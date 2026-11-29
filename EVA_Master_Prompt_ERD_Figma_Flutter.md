# EVA Transport – Master prompt for Claude Code (ERD + Figma + Flutter)

> Paste everything below the line into Claude Code, opened (local session) on the folder
> `D:\Studing\Capstone\Project\Final result\Eva-Transport`.

---

You are working on my EVA Transport capstone project (this folder).

- **Backend:** ASP.NET Core API in `Backend/Eva_Transport_API` (net11.0, SQL Server, EF Core, Identity + JWT, SignalR hub at `/hubs`). Tests are in `Backend/Eva_Transport_API.Tests`.
- **Web frontend:** React + Vite + TS in `Frontend/eva-fleet-navigator-main`.
- **Docs:** `SETUP_GUIDE.md`, `API_DOCUMENTATION.md`. Read them first.

The project already works and has been fixed. **Your job is only these 3 deliverables:** an ERD, Figma designs, and a Flutter mobile app. Do not refactor or "fix" the existing web app or API, except for the small mobile-support changes described in Phase 3. If you notice a real bug, tell me and don't change it on your own.

The job has 4 phases: **Phase 0 → 1 → 2 → 3, in this order.** Do not start a phase before the previous one is finished and I have said "OK".

## Global rules (apply to every phase)

1. **I am a student and not an expert.** Whenever you need something from me (install a tool, sign in, click something, approve), stop and give me numbered steps. Each step must say exactly what to click or type. Tell me how to check it worked, and wait for me to confirm.
2. **Safety first.**
   - Before creating or changing anything, make sure the project is under git. If it is not, run `git init` and make a first commit called "Before ERD/Figma/Flutter". Commit at the end of every phase with a clear message.
   - Never put test data into the real database `Eva_Transport_API`. Run and test only on `Eva_Transport_API_Dev` (launch profile `http-dev-data`, test accounts in `SETUP_GUIDE.md`).
   - Never drop or overwrite a database, delete files outside this folder, or run a migration against the real DB without asking me first.
   - Never print secrets (JWT key, setup token, passwords) into committed files.
3. **Progress file.** Keep `docs/PROGRESS.md` up to date: what is done, what is next, the commands to run, and any decision I made. If this session ends, a new session must be able to continue from that file alone.
4. **Verify everything.** Run the relevant builds and tests after every change (`dotnet build`, `dotnet test`, `npm run build`, `flutter analyze`, `flutter test`). Fix failures before moving on. Never say something works without running it.
5. **Questions.** For decisions that belong to me, explain the options in 2–3 lines each, recommend one, and wait for my answer.
6. **Languages.** All UI text must be bilingual (EN + AR) with correct RTL. Reuse the existing texts in the web app (`src/contexts/LanguageContext.tsx`, `src/i18n/extra.ts`).
7. **Talk to me in Egyptian Arabic.** Keep code, commits and files in English.

---

## Phase 0 – Requirements check (do NOT create anything yet)

Check my machine and tell me, one item at a time, what is missing and how to install it. Run the check commands yourself (`git --version`, `dotnet --version`, `node -v`, `flutter doctor -v`, the SQL Server service, …).

Checklist:

1. **Git** installed. The project is a git repo with a first commit.
2. **.NET SDK 11** and the EF tool (`dotnet tool restore` in `Backend/`).
3. **SQL Server** running. The dev database and the test accounts work. Start the API with `--launch-profile http-dev-data` and prove that the admin, employee, bus driver and truck driver test accounts can sign in. If the dev DB is empty, tell me exactly how to seed it (see `SETUP_GUIDE.md` and `Backend/scripts/seed-dev-data.mjs`).
4. **Node.js 20+**, with `npm install` done in the web frontend. The web app runs.
5. **Mermaid CLI**, for Phase 1: `npx @mermaid-js/mermaid-cli` works (it may download a browser the first time).
6. **Figma**, for Phase 2:
   - I need a Figma account that can edit files.
   - Install the Figma plugin for Claude Code: `claude plugin install figma@claude-plugins-official`. Tell me if I must restart Claude Code or start a new session, and how to sign in to Figma when asked.
   - Check that the Figma tools are available before Phase 2 starts.
7. **Flutter**, for Phase 3. Explain every step:
   - Install the Flutter SDK in a path **without spaces**, e.g. `C:\src\flutter`. Add `C:\src\flutter\bin` to PATH.
   - Install Android Studio, then the Android SDK, Command-line Tools and an emulator (Pixel, recent Android). Run `flutter doctor --android-licenses`.
   - Turn on Windows **Developer Mode** (needed for Flutter plugins on Windows).
   - Install the Flutter and Dart extensions in VS Code.
   - `flutter doctor` must show no errors for Android. Explain that iOS builds need a Mac, so we target Android only.

At the end of Phase 0, give me one table: requirement | status (✅/❌) | what I must do. Then wait.

---

## Phase 1 – ERD (database diagram)

1. Read every model, `AppDbContext`, the `Configurations` folder and the latest migration snapshot. The snapshot is the source of truth for the real schema.
2. Create `docs/ERD.md` with:
   - A full Mermaid `erDiagram` of all business tables:
     - Company
     - Employee
     - Bus, BusDriver, BusTrip, BusTripEmployee, BusMaintenanceRequest
     - Truck, TruckDriver, TruckTrip, TruckMaintenanceRequest
     - Report and its attachments/comments
     - Conversation and messages
     - VehicleLocation
     - Notifications
     - Any join tables
   - For each table: PK, FKs, important columns with types, and nullability.
   - The correct cardinalities, including the many-to-many tables between buses/trucks and drivers.
   - A second, smaller diagram for the Identity tables (AspNetUsers with its links to Employee / BusDriver / TruckDriver, roles, RefreshToken, AccountInvitation).
   - A short English **and** Arabic explanation of each relationship (for my capstone report).
3. Export the diagrams as `docs/ERD.png` (high resolution) and `docs/ERD.svg` with the Mermaid CLI. Open the PNG and check that it is readable, not tiny or cut off. If one diagram is too big, split it by area (Fleet / Trips / Communication / Identity) and export each one.
4. Also produce `docs/ERD.dbml` (dbdiagram.io format), so I can open and edit it on dbdiagram.io.
5. Do not change the database schema.

Commit, update PROGRESS.md, and wait for "OK".

---

## Phase 2 – Figma

Use the Figma MCP tools. If they are not available, stop and help me set them up (Phase 0, item 6).

1. **Web app → Figma** (documentation of the current UI):
   - Start the API (dev DB) and the web frontend.
   - For each role, capture the real screens into a new Figma file named **"EVA Transport – Web"**, one Figma page per role:
     - Public: landing, role intro, login, change password
     - Admin: every tab in the sidebar
     - Bus driver, truck driver, employee: every tab
   - Capture English and Arabic (RTL) versions of the main screens.
   - If you cannot sign in by yourself, tell me exactly what to do.
2. **Design system:** in the same file, create a "Design System" page with the colours, typography, spacing, icons and the main components (buttons, inputs, selects, cards, badges, tables, dialogs), taken from the web app's Tailwind/CSS variables. Use Figma variables and components, not loose shapes.
3. **Mobile design** (the base for Phase 3): create a second file, **"EVA Transport – Mobile"**:
   - Frame size 390×844. Use the same colours, logo and components, adapted for phones.
   - Bottom navigation per role, bottom-sheet forms, large touch targets, and states for loading / empty / error.
   - Light and dark mode. English and Arabic (RTL).
   - Screens for every role, covering the same features as the web app.
   - Show me the list of screens first, and wait for my OK before drawing them all.
4. Give me the links to both Figma files and a list of the frames.

Update PROGRESS.md and wait for "OK" (I will review the designs in Figma).

---

## Phase 3 – Flutter mobile app

Build the app in `Mobile/eva_mobile`, following the approved mobile Figma design. It uses the **same existing API**. Do not build a new backend.

### 3.1 Plan first

Read the API controllers and DTOs, and the web app (pages, `lib/api.ts`, `lib/realtime.ts`, i18n), so the app mirrors the real endpoints, roles and texts. Then propose and wait for my OK on:

- The screen list and navigation per role
- The folder structure
- State management (recommend one, e.g. Riverpod, and explain why in 2 lines)
- The packages: dio, flutter_secure_storage, go_router, flutter_map + OpenStreetMap, signalr_netcore, geolocator + background location, flutter_localizations / intl, …

### 3.2 Small backend changes needed for mobile (backward-compatible, with tests)

- **Auth:** check how the API returns the refresh token. The web app uses an httpOnly cookie, which a mobile app can't use well.
  - Mobile clients must get the refresh token in the response body (for example when the request has the header `X-Client: mobile`).
  - `/api/auth/refresh` and `/api/auth/logout` must accept it in the body.
  - The web app must keep working exactly as now. Run the existing backend and web tests to prove it.
- **Network:** make the API reachable from a phone during development:
  - Android emulator → `http://10.0.2.2:5017`
  - Real phone on the same Wi-Fi → `http://<PC LAN IP>:5017`
  - Add a launch profile that listens on `0.0.0.0` with the dev database. Tell me how to allow port 5017 in Windows Firewall.
  - Android needs cleartext HTTP allowed in debug builds only.

### 3.3 App requirements

- **Login:** one login screen; the role comes from the server. Same first-login password rules as the web. Access token kept in memory, refresh token in secure storage, automatic refresh on 401, and sign-out.
- **Every role gets the same features it has on the web, adapted for mobile.** At least:
  - **Employee:** today's trip, bus live location and ETA, pickup status, notifications, messages, report a problem.
  - **Bus driver:**
    - Today's trips; start / delay / finish a trip
    - Employee pickup list (picked up / absent), route map
    - Report a breakdown, messages, notifications
    - Share GPS while a trip is running, in foreground and background, with proper permission dialogs and a persistent notification
  - **Truck driver:** deliveries, start / delay / finish, route map, GPS sharing (as above), breakdown report, messages, notifications.
  - **Admin:** dashboard stats, live map, and management screens (users, companies, employees, fleet, drivers, trips, reports, maintenance), simplified for mobile, with search.
- **Real-time:** SignalR for notifications, messages and live locations, with reconnect handling.
- **Everywhere:**
  - EN/AR with RTL, light/dark theme
  - Pull-to-refresh; loading / empty / error states
  - Friendly error messages from the API's ProblemDetails
  - The app does not crash when offline

### 3.4 Build in steps

After each step: `flutter analyze`, `flutter test`, run the app on the emulator, and tell me what to try.

1. Setup, theme, i18n/RTL, API client, auth
2. Employee
3. Bus driver
4. Truck driver
5. Admin
6. Messages, notifications, realtime polish
7. App icon and splash screen with the EVA logo; build a release APK (`flutter build apk`). Tell me where the APK file is and how to install it on my phone.

### 3.5 Tests and docs

- Unit and widget tests for auth, the API client and the main flows.
- `Mobile/eva_mobile/README.md`: requirements, how to run on the emulator and on a real phone, how to change the API URL, how to build the APK, and the test accounts.

Commit after each step, and keep PROGRESS.md updated.

---

## Final report

When everything is done, write `docs/FINAL_SUMMARY.md` and also tell me in Arabic:

- What was created in each phase
- How to run everything (API, web, mobile) step by step
- Where the ERD files and the Figma links are
- What is still open or could be improved
