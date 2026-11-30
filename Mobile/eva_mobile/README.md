# EVA Transport – mobile app (Flutter, Android)

The phone app of EVA Transport. It talks to the same ASP.NET Core API as the web dashboard
(`Backend/Eva_Transport_API`) and uses the same accounts, texts (English / Arabic with right-to-left) and colours.

| Role | Tabs | What it does |
|---|---|---|
| Employee (worker) | Home · Map · Messages · Alerts · Report | live arrival time of the bus, live map, call / message the driver, quick messages, notifications, reports with photos |
| Bus driver | Home · Route · Workers · Reports · Messages | start / delay / finish the trip, pickup list (picked up / absent), route map, breakdown report, **location sharing in the background** |
| Truck driver | Home · Deliveries · Route · Reports · Messages | deliveries (today / upcoming / done), start / delay / delivered, route map, reports, location sharing |
| Administrator | Dashboard · Map · Manage · Reports · More | KPIs, live map of all vehicles, users (create, activate, reset password), trips, fleet, drivers, reports (status, assign, comment), analytics |

Everyone: sign in, first-sign-in password change, profile, settings (language, theme, server address), live
notifications and chat (SignalR), unread badges, offline banner.

## 1. What you need

- Flutter 3.44 (Dart 3.12) and the Android SDK (platform 36/37). Check with `flutter doctor`.
- The API running (see the main `SETUP_GUIDE.md` / `START_HERE.md`). **For testing use the dev database** – launch
  profile `http-dev-data` (PC only) or `http-dev-data-lan` (also reachable from a phone on the same Wi-Fi).

## 2. Run on the Android emulator

```powershell
cd Backend/Eva_Transport_API
dotnet run --launch-profile http-dev-data-lan
```

```powershell
cd Mobile/eva_mobile
flutter run
```

The emulator reaches the PC as `10.0.2.2`, so the app's default server address `http://10.0.2.2:5017` works
without changes. Wait ~20 s after a debug build starts before typing (debug builds start slowly).

Moving the emulator's GPS (to test location sharing / arrival times):
`adb emu geo fix <longitude> <latitude>` – e.g. `adb emu geo fix 31.3301 30.0566`.

## 3. Run on a real phone (same Wi-Fi as the PC)

1. Start the API with the LAN profile: `dotnet run --launch-profile http-dev-data-lan` (listens on all network cards, port 5017).
2. Find the PC's address: run `ipconfig` and take the **IPv4 Address** of the Wi-Fi adapter (e.g. `192.168.1.20`).
3. Allow port 5017 through Windows Firewall – open **PowerShell as Administrator** and run:

   ```powershell
   New-NetFirewallRule -DisplayName "EVA API 5017" -Direction Inbound -Protocol TCP -LocalPort 5017 -Action Allow -Profile Private
   ```

   (Your Wi-Fi must be a *Private* network: Settings → Network & internet → Wi-Fi → your network → Private.
   To remove the rule later: `Remove-NetFirewallRule -DisplayName "EVA API 5017"`.)
4. Check from the phone's browser: `http://<PC IP>:5017/api/auth/status` must show a small JSON text.
5. Install the app (section 4) and open it. On the sign-in screen tap the **gear** → **Server address** →
   `http://<PC IP>:5017` → save. Then sign in with a dev account.

## 4. Build the APK

```powershell
cd Mobile/eva_mobile
flutter build apk --release -PevaAllowHttp=true
```

Result: `build/app/outputs/flutter-apk/app-release.apk` (copy it to the phone and open it; allow "install unknown apps").

- `-PevaAllowHttp=true` lets the app use plain `http://` – needed for the local API above. Without it Android allows
  **HTTPS only**, which is what a real deployment (API behind HTTPS) should use. Debug builds always allow HTTP.
- Smaller files, one per phone type: add `--split-per-abi` (most phones use the `arm64-v8a` one).
- A different default server: `--dart-define=EVA_API=https://api.example.com`.
- **Signing:** without extra setup the release APK is signed with the debug key (fine for testing and the demo).
  For a store release create a keystore and `android/key.properties`:

  ```properties
  storeFile=C:/keys/eva-release.jks
  storePassword=...
  keyAlias=eva
  keyPassword=...
  ```

  `key.properties` and `*.jks` are in `.gitignore` – never commit them.

## 5. Location sharing (drivers)

Switching sharing on shows an explanation, then Android's location permission. While sharing, a notification
"Sharing location · Bus …" stays visible and has a **Stop sharing** button. The GPS keeps working with the screen off
(a location foreground service); one position is sent at most every 10 s (`POST /api/locations`). Sharing starts
with a trip / delivery, stops when it is finished, on sign-out and when the app is swiped away, and comes back after
an app restart if it was on.

## 6. Checks

```powershell
flutter analyze
```

```powershell
flutter test
```

49 tests: auth and session, routing rules, ETA / next-stop texts, location sharing (with a fake GPS), and a
sign-in-to-screen flow for every role, tab badges and the offline banner.

## 7. Project layout

```
lib/
  app/        router (role rules), app widget, offline banner / reconnect refresh
  core/       auth (session, secure token storage, refresh), network (Dio + errors), realtime (SignalR),
              location (GPS + foreground service), i18n, theme, models, shared widgets, map
  features/   auth, settings (+ profile), shell (tabs), employee, bus_driver, truck_driver, driver (shared),
              admin, messages, notifications, reports
assets/i18n   en.json / ar.json – generated: node tool/export_i18n.mjs (web texts + tool/mobile_texts.json)
assets/icon   app icon + splash – generated: powershell -File tool/make_icons.ps1, then
              dart run flutter_launcher_icons ; dart run flutter_native_splash:create
```

State management: Riverpod 3. Navigation: go_router (one tab shell per role). Design: `docs/design/mobile`.
