# EVA Transport – final summary (ERD · Figma / design · Flutter)

Work done from `EVA_Master_Prompt_ERD_Figma_Flutter.md`, phases 0 → 3, 29–30 Nov 2026. Day-by-day details, decisions and
the test data are in `docs/PROGRESS.md`.

## Results

| Phase | Result | Where |
|---|---|---|
| 0 – Requirements | Tools checked and installed (Flutter 3.44, Android SDK + emulator, Node, Mermaid, DBML). Android SDK, emulator and Gradle cache moved to D: because C: was full. | `PROGRESS.md` → Machine setup |
| 1 – ERD | Database diagram generated from the real EF model and checked against the dev database: Mermaid, PNG, SVG, DBML, explanation in English and Arabic. | `docs/ERD.md`, `docs/ERD.png/.svg`, `docs/ERD.dbml`, `docs/erd/` |
| 2 – Design | Web screens + design system in Figma (as far as the Figma Starter plan allowed). Mobile design: **44 screens / 66 PNGs** for all four roles, dark / light, English / Arabic, drawn with the app's own tokens (HTML → PNG). | Figma file (link in `PROGRESS.md`), `docs/design/mobile/` |
| 3 – Flutter app | Android app for employee, bus driver, truck driver and administrator on the same API. | `Mobile/eva_mobile/` (see its `README.md`) |

## The mobile app

- **Employee:** live arrival time of the bus (updates with every GPS fix), live map, call / message the driver, quick
  messages, notifications, reports with photo / PDF attachments.
- **Bus driver:** start / delay (reason, minutes, note) / breakdown / finish, pickup list (picked up / absent), next-stop
  ETA, route map, **location sharing that keeps working with the screen off** (foreground service, "Stop sharing" in
  the notification, max one position every 10 s).
- **Truck driver:** deliveries today / upcoming / done, delivery detail with map, start / delay / delivered, route map,
  reports, location sharing.
- **Administrator:** KPIs and live activity, live map of all vehicles, users (create with generated password,
  activate / deactivate, reset password), companies, employees, fleet, drivers, trips (+ new bus trip), maintenance,
  reports (status, assign, comments, photos), analytics, system status, broadcast.
- **Everyone:** EN / AR with right-to-left, dark / light theme, sign-in with secure token storage and automatic
  refresh, first-sign-in password change, profile, live chat and notifications (SignalR), unread badges, offline banner
  that keeps the last data and reloads when the connection returns, EVA icon and splash screen.

Stack: Flutter 3.44, Riverpod 3, go_router, Dio, SignalR, flutter_map (OpenStreetMap), geolocator +
flutter_foreground_task. Structure: feature folders (`lib/features/<role>`), shared core (`lib/core`).

## Changes outside the app

- **API (allowed by the task):** commit `ae7e681` – with the header `X-Client: mobile` the API returns the refresh
  token in the response body (login, refresh, change-password) and logout accepts it in the body; the web (cookie)
  flow is unchanged. New launch profile `http-dev-data-lan` (dev database, reachable from a phone). One new API test.
- **Web:** no changes by this work. A bug found in the web (bus-driver banner said "All pickups done" while workers
  were still waiting, when the GPS was stale) was reported; the owner fixed it separately in commit `36f8624`.

## Checks (last run 30 Nov 2026)

| Part | Command | Result |
|---|---|---|
| Flutter app | `flutter analyze` / `flutter test` | no issues / **49 tests passed** |
| API | `dotnet test Eva_Transport_API.Tests` | **62 passed** |
| Web | `npx vitest run` | **113 passed** |
| Release APK | `flutter build apk --release -PevaAllowHttp=true` | built, installed and run on the emulator |

Every role was also run on the Android emulator against the **dev database** with live data (fake GPS for the
moving bus / truck, screen-off location sharing, network off / on). Screenshots were sent at the end of each step.

## Data safety

All testing used the dev database `Eva_Transport_API_Dev` (`isDevDatabase = true` checked through the API). The real
database was not touched, no migration was run, and no secrets were written to committed files. Test data added to
the dev database is listed in `PROGRESS.md` (trip #6, deliveries DEL-3 / DEL-4, report #3 comment, one chat message).

## Known limits / possible next steps

- iOS is not set up (the project has no `ios/` folder); the app targets Android.
- Editing companies, employees, vehicles, drivers and maintenance, and opening PDF attachments, stay on the web
  dashboard (the app shows them read-only).
- The release APK is signed with the debug key unless `android/key.properties` is added (see the app README); for a
  public release the API should run behind HTTPS and the APK be built without `-PevaAllowHttp=true`.
- OpenStreetMap's public tile server is fine for a demo; a production app should use its own or a paid tile provider.
- Optional Figma follow-up (when the plan's limit resets): upload the mobile PNGs to a Figma file and finish the
  design-system page (steps in `PROGRESS.md`).

## Commits

`63be72f` ERD · `254f2b7`, `3ce983b` mobile design · `ae7e681` API mobile auth · `f48398f` step 1 setup ·
`733de49` employee · `17d76a1` bus driver · `3f0f703` truck driver · `0ae0e64` admin · `222128d` polish ·
step 7 (icon, splash, release build, README, this summary) – see `git log`.
