# EVA Transport – progress: ERD, Figma, Flutter

Task description: `EVA_Master_Prompt_ERD_Figma_Flutter.md` (repository root). Phases run in order 0 → 1 → 2 → 3, and each
phase waits for the owner's "OK" before the next one starts. Talk to the owner in Egyptian Arabic; code, commits and files are in English.

## Status

| Phase | Status | Notes |
|---|---|---|
| 0 – Requirements check | ✅ Done (2026-11-29) | See "Machine setup" below |
| 1 – ERD | ✅ Done, waiting for the owner's OK | `docs/ERD.md`, `docs/ERD.png/.svg`, `docs/erd/`, `docs/ERD.dbml` |
| 2 – Figma | ✅ Done, waiting for the owner's OK (with Figma limits, see below) | Web file in Figma; **mobile design drawn as HTML → PNG** in `docs/design/mobile` (owner chose this when the Figma Starter plan blocked further MCP calls). Optional later: upload the PNGs to a Figma file "EVA Transport – Mobile" and finish the Design System page layout. |
| 3 – Flutter app | ✅ All 7 steps done (2026-11-30) – summary in `docs/FINAL_SUMMARY.md` | Step 1: setup, theme, i18n/RTL, API client, auth, role shells. Step 2: employee home (live ETA, mini map, next bus, call/message driver, quick messages), live map, notifications, conversations + chat, my reports + report sheet (attachments) + report detail; SignalR (message, notification, location, conversationRead). Step 3: bus driver home (start / delay sheet / breakdown / resume / finish, route progress, next-stop ETA), pickup list (✓ picked up, ✗ absent, change status), route map, reports (bus types), notifications bell; GPS sharing in a location foreground service with a "Stop sharing" notification button, resumes after restart, stops on finish/sign-out. Verified on the emulator incl. screen off. Step 4: truck driver home (current/next delivery, start / delay / resume / delivered, sharing, today's numbers), deliveries (today / upcoming / done) → detail (map, from/to, planned, cargo, actions, report), route map, reports (truck types); sharing starts with a delivery and stops when none is running; shared driver widgets in features/driver. Step 5: admin dashboard (KPIs, live activity, new trip, broadcast), live map (all vehicles, filter, search, vehicle card), manage hub → users (search, role filter, create account with generated password, activate/deactivate, reset password), companies, employees, fleet, drivers, trips (today/live/delayed/done + new bus trip), maintenance; reports (status filter, assigned to me) → detail with status, assignee, comments, photo attachments; More → analytics, system, broadcast, messages, notifications, settings. Step 6: live unread badges on the Messages / Alerts tabs, offline banner with Retry (connectivity_plus) on every screen, screens keep the last data when a refresh fails, data reloads when the network or SignalR comes back, My profile + voluntary password change. Step 7: EVA app icon (adaptive) and splash screen, release APK (`-PevaAllowHttp=true` for the LAN test, optional `android/key.properties` signing), app README with phone / firewall steps, `docs/FINAL_SUMMARY.md`. |

## Phase 3 – how to build and run the app (state after step 1)

- Backend change (commit ae7e681): `X-Client: mobile` → refresh token in the body (login, refresh, change-password), logout accepts
  `{ refreshToken }`. Launch profile `http-dev-data-lan` (dev DB on http://0.0.0.0:5017).
- Android SDK moved to **D:\Android\sdk** (C: was full and stalled the Gradle build). User env vars: `ANDROID_HOME`,
  `ANDROID_SDK_ROOT` = D:\Android\sdk, `ANDROID_AVD_HOME` = D:\Android\avd, `GRADLE_USER_HOME` = D:\Android\gradle;
  `flutter config --android-sdk D:\Android\sdk`. npm cache was cleared (re-downloads on demand).
- Project fixes: `compileSdk = 37` (permission_handler needs it; platform `android-37.0` installed),
  `kotlin.incremental=false` in android/gradle.properties (Kotlin incremental caches fail across drives D:/C: on Windows).
- Texts: `node tool/export_i18n.mjs` regenerates assets/i18n/{en,ar}.json from the web's src/i18n + tool/mobile_texts.json.
- Run: API `cd Backend/Eva_Transport_API; dotnet run --launch-profile http-dev-data-lan`; emulator
  `& D:\Android\sdk\emulator\emulator.exe -avd Pixel_8_API_36`; app `cd Mobile/eva_mobile; flutter run` (first Gradle build ≈ 15 min).
- Checks: `flutter analyze` (clean), `flutter test` (49 tests after step 6).
- Offline test on the emulator: `adb shell svc wifi disable` + `adb shell svc data disable` (and `enable` to come back).
- Dev-DB change in step 6: message #11 "Arriving in 5 minutes, please be ready." from the bus driver to the employee
  (conversation #1), sent through the API to test the live badge.
- Admin lists (step 5): provider keys are records with the filters as a sorted "k=v&k=v" string (`filtersOf`) – a Map in a
  provider key compares by identity and made the list reload forever. Lists are read-only except users and reports;
  editing companies/employees/fleet/drivers/maintenance stays on the web dashboard. PDF attachments open on the web.
- Dev-DB changes made in step 5 (through the app as admin): report #3 assigned to the dev admin (Open → Assigned) with the
  comment "Mechanic booked for tomorrow 9:00". No accounts or trips were created.
- Map fix (step 4): `CameraFit.bounds(..., forceIntegerZoomLevel: true)` – at some fractional fitted zooms flutter_map drew no
  tiles until the user zoomed (seen on the truck route).
- Dev-DB test data made for step 4 (as admin through the API): truck deliveries #3 "DEL-3" (Nasr City depot → Ring Road
  warehouse, now Completed through the app) and #4 "DEL-4" (Ring Road warehouse → El Obour market, Scheduled) for truck #1 / driver #1.
- GPS sharing design (step 3, lib/core/location): the GPS stream runs inside the flutter_foreground_task service engine and
  each fix is passed to the app, which posts it (max 1 per 10 s). Why: geolocator stops the app engine's stream when the
  screen goes off; the plugin option `stopWithTask: true` (v11) stops the service on every app pause, so it is NOT used –
  `android:stopWithTask="true"` in the manifest stops it when the app is swiped away; `forceLocationManager` avoids Google
  fused "stationary throttling" with the screen off. Emulator test: `adb emu geo fix <lng> <lat>`.
- Dev-DB note (step 3): the emulator's default position (Mountain View, 37.42,-122.08) was sent 4 times for bus #1 before the
  test GPS was set, so trip #6's driven path has a jump to California (dev data only; harmless).
- Reported (web): the web NextStopEta said "All pickups done" whenever the server gave no next stop (stale GPS) even if
  workers still waited – fixed by the owner in commit 36f8624; the app does the same (first waiting worker).
- Step 7: icon / splash images come from `tool/make_icons.ps1` (crop of assets/images/logo.png), then
  `dart run flutter_launcher_icons` and `dart run flutter_native_splash:create`. Release APK:
  `flutter build apk --release -PevaAllowHttp=true` → build/app/outputs/flutter-apk/app-release.apk (not committed).
  Final checks: Flutter 49 tests, API 62, web 113.
- Dev-DB test data made for step 2 (as admin through the API): trip #1 (stale, InProgress since 28 Nov) set to Completed;
  new bus trip #6 "Evening shift" with employee #1. Live test: `node Backend/scripts/fake-gps.mjs --trip 6 --speed 12 --interval 2`
  (EVA_DRIVER_EMAIL=busdriver@eva-dev.test, password from the owner).
  Step 3 changed trip #6 through the app: status Delayed ("Heavy Traffic · +10 min · Accident on Salah Salem"), employee #1 PickedUp.
- Emulator tip: after installing, wait ~20 s before typing; input sent while a debug build is still starting triggers
  Android's "isn't responding" dialog (not an app bug – verified: 0 % CPU, no Flutter errors, works when left to start).
- Old notifications (before the server sent textKey) show raw values like "InProgress" on web and mobile; new ones are translated.

## Next step

All phases are done. Possible follow-ups (owner's choice): the optional Figma upload below, iOS setup, release signing
with a real keystore, an HTTPS deployment of the API.

Decisions (2026-11-29): the owner did not want to apply for Figma for Education; chose option 1 = draw the mobile design
outside Figma (HTML → PNG with the same tokens) and upload to Figma later when the limit resets. Approved the 3 samples and the screen list.

Optional Figma follow-up (when the Figma MCP limit resets):
1. Finish the Design System page layout (the last call failed before running – re-check the page first, nothing should exist named `01 · Colors`):
   sections `00 · Cover`, `01 · Colors` (Dark + Light panels bound to the variables), `02 · Typography`, `03 · Spacing, radius & effects`,
   restyle the `Icons` section (4:160, white background → bg/background), and gather all component sets into a `05 · Components` section
   with a showcase (Input error instance with helper "Enter a valid email address.").
2. Create "EVA Transport – Mobile" and upload `docs/design/mobile/png/*.png` into 390×844 frames (one `upload_assets` call per ≤60 images).

## Phase 2 – Figma (state)

Figma connection: the **Figma connector** in the Claude app (tools `mcp__8e460424-…__use_figma` etc.). The plugin
`plugin:figma:figma` never authenticated; the connector did. Account team: "Mina samih's team" (`team::1471581472378315343`,
Starter plan → max 3 pages per file, 1 mode per variable collection, limited MCP calls).

**File "EVA Transport – Web"** – https://www.figma.com/design/wBaddUy3isZeAeke4CN72W

| Page | Content |
|---|---|
| `Design System` (0:1) | Variables, styles, 32 icon components, component sets (below). Documentation layout not finished. |
| `Web – Public & Admin` (1:2) | Sections: Public EN (landing, 3 role intros, sign in, change password), Public AR, Admin EN (14 tabs + profile), Admin AR (dashboard, map, messages) |
| `Web – Drivers & Employee` (1:3) | Sections: Bus driver EN (6 tabs) / AR (3), Truck driver EN (5) / AR (3), Employee EN (5) / AR (3) |

- 52 real screenshots, 1440×900 (public pages full height), dark theme (the site always opens dark), captured from the running
  web app on the **dev database** with headless Chrome (`puppeteer-core`). The change-password screen was captured by rewriting
  `mustChangePassword` to `true` in the browser only (CDP) – no database change.
- Decision (owner: "choose what you think is best"): Starter plan allows 3 pages, so roles are **sections** on 2 pages instead of one page per role.
- The Figma tool that imports a web page as editable layers (`generate_figma_design`) is not available on this plan, so the web file
  documents the real UI as screenshots; the editable work is the Design System and the Mobile file.

**Variables** (Starter: 1 mode per collection → Dark and Light are two collections with identical names):
`Color – Dark` (VariableCollectionId:3:3, 25 vars, VariableID:3:4…3:28), `Color – Light` (3:29, 25 vars, 3:30…3:54),
`Spacing` (3:55: spacing/1,2,3,4,5,6,8,12 = 4…48 px), `Radius` (3:64: sm 8, md 10, lg 12, 2xl 16, full). Scopes and WEB code syntax set (`hsl(var(--primary))` …).
**Text styles:** Heading/Display, H1, H2, H3, Stat/Value (Space Grotesk); Body/Large, Default, Small, Label/Default, Small, Caps (Inter).
**Effect styles:** Glow/Primary, Elevation/Card.
**Components:** `Icon/*` ×32 (lucide-react SVGs from node_modules), `Button` set 5:52 (Primary/Secondary/Outline/Ghost/Destructive × Default/Disabled;
props Label, Show icon, Icon), `Badge` 5:63 (Success/Warning/Destructive/Primary/Muted), `Sidebar item` 5:74 (Default/Active),
`Input` 6:58 (Default/Focus/Error/Disabled), `Select` 6:80 (Closed/Open), `Stat card` 6:81, `Table/Header row` 6:92, `Table/Row` 6:98, `Table` 6:112, `Dialog` 6:162.
All fills/strokes/text colours bound to `Color – Dark`; padding/gap/radius bound to Spacing/Radius.
Gotcha learned: after `setBoundVariableForPaint`, set the paint `opacity` in a later step (or on the existing paint) – in the same
creation call the opacity was dropped; and pass the resolved colour as the base colour, otherwise instances can render black.

Bug noticed (not fixed, reported to the owner): some activity-feed items show the raw status `InProgress` instead of the translated "In progress".

**Mobile screen list (proposed, waiting for the owner's OK)** – see the chat / `docs/PROGRESS.md` history; summary:
Shared (splash, sign in, change password, profile, settings, notifications, conversations, chat, states) · Employee (home, live map + ETA,
report sheet) · Bus driver (home + trip actions + GPS sharing, trip/delay sheet, route map, pickup list, breakdown sheet, location permission)
· Truck driver (deliveries, delivery detail, route map, breakdown) · Admin (dashboard, live map, manage hub + 7 searchable lists with
detail/edit sheets, reports + detail, analytics).

## Phase 1 – ERD (what was made)

- `docs/erd/schema.mjs` – the single source: 30 tables, 57 relationships, written from
  `Backend/Eva_Transport_API/Data/AppDbContextModelSnapshot.cs` (last migration `20261128200129_NotificationTextTemplates`).
  It was checked against the real dev database `Eva_Transport_API_Dev`: every column, type, nullability, foreign key and ON DELETE rule matches.
- `docs/erd/generate-erd.mjs` – generates everything else from `schema.mjs`:
  - `docs/ERD.md` – 5 Mermaid diagrams, relationship explanations in English and Arabic, a column table per table, notes.
  - `docs/ERD.png` (8362×8386) and `docs/ERD.svg` – full diagram of all business tables.
  - `docs/erd/ERD-fleet`, `ERD-trips`, `ERD-communication`, `ERD-identity` (`.png` and `.svg`) – smaller, easier to read diagrams.
  - `docs/erd/*.mmd` – Mermaid sources, `docs/erd/mermaid-config.json` – render settings.
  - `docs/ERD.dbml` – for dbdiagram.io (validated with `@dbml/cli dbml2sql`: 30 tables, 57 foreign keys).
- No database schema change was made.

Regenerate after a schema change (update `schema.mjs` first):
```powershell
node docs/erd/generate-erd.mjs              # text files + images (uses npx @mermaid-js/mermaid-cli@12.2.0)
node docs/erd/generate-erd.mjs --no-render  # text files only
```
Note: the full diagram is rendered at scale 2 because headless Chromium leaves blank tiles in PNGs larger than ~10 000 px.

## Machine setup (Phase 0 results)

| Tool | Version / location |
|---|---|
| Git | 2.52 |
| .NET SDK | 11.0.100, EF tool `dotnet-ef` 11.0.0 (`dotnet tool restore` in `Backend/`) |
| SQL Server | `localhost` (MSSQLSERVER); databases `Eva_Transport_API` (real), `Eva_Transport_API_Dev` (testing), `Eva_Transport_API_Demo` (presentation) |
| Node.js | 24.21 / npm 11.19 |
| Mermaid CLI | 12.2.0 via `npx` |
| Figma plugin | `figma@anthropic-plugin-directory` installed (user scope). The name in the master prompt (`claude-plugins-official`) does not exist here. Sign-in still needed. |
| Flutter | 3.44.6 stable at `C:\Users\MN-X\source\SDK\flutter` (path without spaces) |
| Android Studio | 2026.2.2 at `C:\Program Files\Android\Android Studio` |
| Android SDK | `%LOCALAPPDATA%\Android\sdk`: platform 36, build-tools 36.1.0, NDK 28.2.13676358, emulator, cmdline-tools (new `android` CLI; `sdkmanager` is deprecated) |
| Emulator | AVD `Pixel_8_API_36` (Google Play, x86_64), data partition 6 GB |
| Windows | Developer Mode on |

**Decisions made by the owner**
- Low disk space (C: ~10 GB free, D: ~9 GB free): the emulator and the Gradle cache live on D:
  user environment variables `ANDROID_AVD_HOME=D:\Android\avd` and `GRADLE_USER_HOME=D:\Android\gradle`.
  Undo: delete these two variables (and the folders).
- Android target only (iOS needs a Mac).
- The owner accepted the Android SDK License Agreement.

**Known harmless warning:** `flutter doctor` shows "Android license status unknown". Flutter looks for text that the old
`sdkmanager --licenses` printed; the new Android CLI no longer prints it. The license file exists and a test app was built and run on the emulator.

**Start the emulator** (the variable must be set in that shell, or open a new terminal after the variable was saved):
```powershell
& "$env:LOCALAPPDATA\Android\sdk\emulator\emulator.exe" -avd Pixel_8_API_36
```

## Test accounts

Dev database (`dotnet run --launch-profile http-dev-data` in `Backend/Eva_Transport_API`): the four accounts in `SETUP_GUIDE.md`
(`admin@eva-dev.test`, `employee@eva-dev.test`, `busdriver@eva-dev.test`, `truckdriver@eva-dev.test`). All four sign in.
The three non-admin accounts already changed their first-login password, so their passwords are **not** the ones in SETUP_GUIDE.md –
ask the owner (never write them into a committed file).

## Things to remember

- Never put test data into `Eva_Transport_API` (real DB). Use `Eva_Transport_API_Dev`.
- `Email&Password.txt` and `How to run the project.txt` in the repository root are the owner's own files – do **not** commit them.
- Run `dotnet build`, `dotnet test`, `npm run build`, `flutter analyze`, `flutter test` after relevant changes; commit at the end of every phase.
