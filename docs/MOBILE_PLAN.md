# EVA Transport – Flutter app plan (Phase 3.1, waiting for the owner's OK)

App: `Mobile/eva_mobile` (Android only – iOS builds need a Mac). Same API as the web app, no new backend.
Design: `docs/design/mobile` (44 screens, README there). Flutter 3.44.6 / Dart 3.12.2.

## 1. Screens and navigation per role

The role comes from the server (`MeDto.role`). After sign-in the router sends the user to their role shell.
If `mustChangePassword` is true every route goes to *Change password* (same rule as the web, the API also enforces it).

| Role | Bottom navigation (tabs) | Screens behind the tabs |
|---|---|---|
| Employee | Home · Map · Messages · Alerts · Report | home (ETA, next bus, driver call/message, quick messages), live map + ETA, conversations → chat, notifications, my reports + report sheet |
| Bus driver | Home · Route · Workers · Reports · Messages | home (today's trips, start / delay / finish, next-stop ETA, GPS sharing), route map, pickup list (picked up / absent), delay sheet, breakdown report sheet, conversations → chat |
| Truck driver | Home · Deliveries · Route · Reports · Messages | home (current delivery, delay / delivered, GPS sharing), deliveries list → detail (start / delay / report), route map, report sheet, conversations → chat |
| Admin | Dashboard · Map · Manage · Reports · More | dashboard KPIs + activity, live map, manage hub → users, companies, employees, fleet, drivers, trips, maintenance (searchable lists, detail, create/edit sheets, activate / deactivate, reset password), reports → report detail (status, assign, comment, attachments), More → analytics, messages, notifications, settings |
| Shared | – | splash, sign in, change password, profile, settings (language, theme, sign out), notifications, conversations, chat, loading / empty / error / offline states |

## 2. Folder structure (feature-first)

```
Mobile/eva_mobile/
  lib/
    main.dart · app.dart                 MaterialApp.router, theme, locale, RTL
    core/
      config/      api base URL (--dart-define=EVA_API=… with a Settings override for testing on a phone)
      network/     Dio client, auth interceptor (Bearer + single-flight refresh on 401), ProblemDetails → ApiException
      auth/        session (access token in memory, refresh token in flutter_secure_storage), auth repository
      realtime/    SignalR hub client (/hubs/eva), reconnect + status stream, events: message, notification, location, conversationRead
      i18n/        loader for assets/i18n/{en,ar}.json, t('key', {args}), RTL via Directionality
      theme/       tokens copied from the web (dark default, light), text styles, component themes
      widgets/     the design kit: EvaCard, StatusBadge, EvaButton, AppBar/TopBar, BottomSheetForm, ListRow, StatCard,
                   StateViews (loading skeleton / empty / error + retry / offline banner), EvaMap (flutter_map + OSM)
    features/
      auth/ home/ trips/ pickups/ deliveries/ map/ location_sharing/ reports/ messages/ notifications/ profile/ admin/
        each: data/ (API calls + models) · application/ (Riverpod providers / notifiers) · presentation/ (screens, widgets)
  assets/  i18n/en.json, ar.json (generated) · fonts/ (Inter, Space Grotesk, Noto Sans Arabic – OFL) · images/logo.png
  tool/    export_i18n.mjs – converts the web's src/i18n/*.ts into the JSON files (one source of truth for texts)
  test/    unit + widget tests
  android/ debug-only cleartext HTTP, location + foreground-service permissions
```

## 3. State management – Riverpod (`flutter_riverpod` 3)

Recommended: Riverpod. Providers are checked at compile time and can be overridden in tests (fake API, fake storage),
and its `AsyncValue` (loading / error / data) maps directly onto our loading / error / empty screens without BuildContext tricks.
(Alternatives: Bloc – more boilerplate for this size; Provider – weaker async and testing story.)

## 4. Packages (latest versions that support Dart 3.12)

| Package | Version | Why |
|---|---|---|
| flutter_riverpod | 3.5.0 | state management |
| go_router | 18.1.4 | routing, role-based redirects, tab shells |
| dio | 5.11.1 | HTTP, interceptors (auth refresh, ProblemDetails) |
| flutter_secure_storage | 11.2.0 | refresh token in Android Keystore |
| signalr_netcore | 1.4.4 | real-time hub, automatic reconnect |
| flutter_map + latlong2 | 8.3.2 / 0.10.1 | OpenStreetMap maps (same tiles as the web) |
| geolocator | 14.1.2 | GPS fixes |
| flutter_foreground_task | 11.0.3 | foreground service with a persistent notification → GPS keeps working when the screen is off |
| permission_handler | 13.0.2 | location (while in use → all the time) and notification permissions with explanation screens |
| flutter_localizations + intl | SDK / 0.20.3 | Arabic/English, dates, RTL |
| shared_preferences | 2.5.6 | language, theme, API URL override |
| connectivity_plus | 7.3.2 | offline banner |
| image_picker / file_picker | 1.2.4 / 13.4.1 | report attachments (photo or PDF) |
| url_launcher | 6.3.3 | call the driver |
| flutter_launcher_icons / flutter_native_splash | 0.14.4 / 2.4.8 | app icon and splash with the EVA logo |
| mocktail (dev) | 1.0.5 | test fakes |

Fonts are bundled instead of `google_fonts` (9.0 needs Dart 3.13; bundling also works offline).

## 5. Backend changes for mobile (Phase 3.2 – small, backward-compatible, with tests)

Today: `/refresh` already accepts `{ refreshToken }` in the body, but `/login` and `/change-password` only set the
refresh token as an httpOnly cookie, and `/logout` only reads the cookie.

- When a request has the header `X-Client: mobile`, `login`, `refresh` and `change-password` also return
  `refreshToken` and `refreshExpiresAt` in the JSON body (new optional fields; the web gets exactly the same response as now).
- `/logout` also accepts `{ refreshToken }` in the body.
- Integration tests for the mobile path (login → refresh with body → rotation → logout) + all existing backend (35) and web tests stay green.
- New launch profile `http-dev-data-lan`: dev database, listens on `http://0.0.0.0:5017` (emulator `10.0.2.2:5017`, phone `http://<PC LAN IP>:5017`).
  Windows Firewall rule for port 5017 – I will give exact steps.
- Android cleartext HTTP allowed in **debug builds only** (debug manifest); release uses HTTPS.

## 6. GPS sharing (drivers)

Start sharing → explanation screen → "While using the app" → then "Allow all the time" (Android requires the second step in
Settings) → notification permission → foreground service with a persistent notification ("Sharing location · Bus #12",
*Stop sharing* action). Fixes from geolocator are posted to `POST /api/locations` at most every 10 s (same as the web,
API limit 120/min), with the vehicle id of the driver's assignment. Stops when the trip finishes or the driver signs out.

## 7. Build steps (each ends with `flutter analyze`, `flutter test`, a run on the emulator and a commit)

1. Setup, theme, i18n/RTL, API client, auth (sign in, refresh, sign-out, change password) + backend change 3.2
2. Employee  3. Bus driver  4. Truck driver  5. Admin  6. Messages, notifications, realtime polish
7. App icon + splash, release APK (`flutter build apk`), README

## 8. Not included (tell me if you want them)

- Push notifications when the app is fully closed (needs Firebase Cloud Messaging + a server change). In-app notifications
  work while the app is open, and drivers keep the foreground service running while sharing.
- iOS build (needs a Mac).
