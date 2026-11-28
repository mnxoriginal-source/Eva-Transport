# EVA Transport – web app

React + Vite + TypeScript front end of EVA Transport (employee transportation: buses that pick up workers, trucks that
deliver cargo). The API lives in `../../Backend`; see `../../SETUP_GUIDE.md` for the full setup and the two databases.

## Run

```sh
npm install
npm run dev        # http://localhost:8080 – /api and /hubs are proxied to the API (default http://localhost:5017)
```

Checks used before every commit:

```sh
npx tsc -p tsconfig.app.json --noEmit
npm run lint
npm test
npm run build
```

## Notes

- **Languages**: English and Arabic. All texts are in `src/i18n/` (EN + AR side by side); Arabic switches the page to
  right-to-left, so layouts use logical classes (`ms-`/`me-`, `start-`/`end-`, `text-start` …).
- **Public demos** (`/intro/:role`, `/feature/...`) run on simulated data along real Cairo streets and always show a
  "Demo — simulated data" badge. The routes are in `src/demo/routes/*.json`, generated once with
  `node scripts/build-demo-routes.mjs` (OpenStreetMap data via the OSRM demo server). The app never calls OSRM.
- **Maps** use OpenStreetMap tiles by default (`VITE_MAP_TILE_URL` to change). Leaflet and the charts are loaded only
  when a map or chart is shown.

## GPS tracking: what it can and cannot do

Drivers share their position from the **browser** on their phone (Geolocation API): a position is sent at most every
10 s while the driver has the dashboard open and has pressed "Start sharing". While sharing, the page asks the browser
to keep the screen on (Screen Wake Lock) and tells the driver to keep the page open.

This stops when the tab is closed, the driver switches to another app or the phone is locked – browsers do not run web
pages in the background. **For production use a background tracker is needed**: a native app (Android/iOS background
location) or an installed PWA with a native wrapper, posting to the same `POST /api/locations` endpoint.
