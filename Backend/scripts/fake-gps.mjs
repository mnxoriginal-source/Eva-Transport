#!/usr/bin/env node
/**
 * Drives a bus without a bus: posts GPS fixes for the bus driver's current trip, along the trip's planned path
 * (start → each waiting pickup point in order → destination), so you can watch the live map, the employee's
 * "Your bus arrives in ~X min" and the "about 1 km away" / "arrived" notifications.
 * Use it on the DEV database only.
 *
 *   PowerShell:
 *   $env:EVA_API="http://localhost:5017"; $env:EVA_DRIVER_EMAIL="busdriver@eva-dev.test"; $env:EVA_DRIVER_PASSWORD="<the driver's password>"
 *   node Backend/scripts/fake-gps.mjs              # 40 km/h, a fix every 2 s
 *   node Backend/scripts/fake-gps.mjs --speed 120  # faster (still real time: the API rejects future timestamps)
 *   node Backend/scripts/fake-gps.mjs --trip 5 --no-pickup
 *
 * Options: --speed <km/h> (40) · --interval <s> (2) · --trip <id> (driver's current/next trip) · --dwell <s> (10)
 *          --no-pickup (do not mark workers picked up) · --no-start (do not start a scheduled trip)
 * Stop with Ctrl+C.
 */
const API = (process.env.EVA_API ?? "http://localhost:5017").replace(/\/+$/, "");
const EMAIL = process.env.EVA_DRIVER_EMAIL, PASSWORD = process.env.EVA_DRIVER_PASSWORD;
const arg = (name, def) => { const i = process.argv.indexOf("--" + name); return i > 0 ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes("--" + name);
const SPEED = Number(arg("speed", 40)), INTERVAL = Number(arg("interval", 2)), DWELL = Number(arg("dwell", 10));
if (!EMAIL || !PASSWORD) { console.error("Set EVA_DRIVER_EMAIL and EVA_DRIVER_PASSWORD (a bus driver of the dev database)."); process.exit(1); }

let token = "";
async function call(method, path, body) {
  const res = await fetch(API + path, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${data?.detail ?? data?.title ?? text}`);
  return data;
}
const R = 6371000, rad = (d) => (d * Math.PI) / 180;
const dist = (a, b) => { const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const bearing = (a, b) => { const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0])); const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1])); return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360; };
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function main() {
  const login = await call("POST", "/api/auth/login", { email: EMAIL, password: PASSWORD });
  if (login.user.mustChangePassword) throw new Error("This driver must choose a new password first: sign in once in the app.");
  token = login.accessToken;

  let tripId = arg("trip");
  if (!tripId) {
    const d = await call("GET", "/api/dashboard/bus-driver");
    tripId = d.currentTrip?.id ?? d.upcomingTrips?.[0]?.id;
    if (!tripId) throw new Error("This driver has no current or upcoming trip. Create one in Admin → Trips (with workers that have a pickup point).");
  }
  let trip = await call("GET", `/api/bus-trips/${tripId}`);
  if (trip.status === "Scheduled" && !flag("no-start")) { trip = await call("PATCH", `/api/bus-trips/${tripId}/status`, { status: "InProgress" }); console.log(`▶ trip #${tripId} started`); }
  if (trip.status !== "InProgress" && trip.status !== "Delayed") throw new Error(`Trip #${tripId} is ${trip.status}; only a running trip gets an ETA.`);

  const stops = (trip.employees ?? []).filter((e) => e.pickupStatus === "Waiting" && e.pickupLatitude != null && e.pickupLongitude != null)
    .sort((a, b) => a.pickupOrder - b.pickupOrder);
  if (stops.length === 0) console.warn("No waiting worker with a pickup point – the bus will only drive to the destination.");
  // planned path: start (or 2.5 km before the first stop) → stops → destination
  const first = stops[0] ? [stops[0].pickupLatitude, stops[0].pickupLongitude] : null;
  const start = trip.start?.latitude != null ? [trip.start.latitude, trip.start.longitude] : first ? [first[0] - 0.0225, first[1]] : null;
  if (!start) throw new Error("The trip has no start point and no pickup points.");
  const points = [{ p: start, label: trip.start?.name ?? "start" }, ...stops.map((s) => ({ p: [s.pickupLatitude, s.pickupLongitude], label: `${s.name} (${s.pickupLocation})`, stop: s }))];
  if (trip.destination?.latitude != null) points.push({ p: [trip.destination.latitude, trip.destination.longitude], label: trip.destination.name ?? "destination" });

  console.log(`🚌 ${trip.busPlateNumber}: ${points.length - 1} legs at ${SPEED} km/h, a fix every ${INTERVAL}s (Ctrl+C to stop)`);
  const step = (SPEED / 3.6) * INTERVAL;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1].p, b = points[i].p, len = dist(a, b), head = bearing(a, b);
    for (let d = 0; d < len; d += step) {
      const k = Math.min(1, d / len);
      const jitter = () => (Math.random() - 0.5) * 0.00006; // a few metres, like a phone
      await call("POST", "/api/locations", { vehicleType: "Bus", vehicleId: trip.busId, latitude: a[0] + (b[0] - a[0]) * k + jitter(), longitude: a[1] + (b[1] - a[1]) * k + jitter(), speedKmh: SPEED, heading: head, accuracyMeters: 6, recordedAt: new Date().toISOString() });
      const eta = await call("GET", `/api/bus-trips/${tripId}/eta`);
      const next = eta.stops.find((s) => s.employeeId === eta.nextStopEmployeeId);
      process.stdout.write(`\r  → ${points[i].label.slice(0, 40).padEnd(40)} ${Math.round(len - d).toString().padStart(5)} m · ETA status ${eta.status}${next?.etaSeconds != null ? ` · next stop in ~${Math.max(1, Math.ceil(next.etaSeconds / 60))} min` : ""}      `);
      await sleep(INTERVAL);
    }
    await call("POST", "/api/locations", { vehicleType: "Bus", vehicleId: trip.busId, latitude: b[0], longitude: b[1], speedKmh: 0, heading: head, accuracyMeters: 5, recordedAt: new Date().toISOString() });
    console.log(`\n✓ reached ${points[i].label}`);
    if (points[i].stop) {
      await sleep(DWELL);
      if (!flag("no-pickup")) { await call("PATCH", `/api/bus-trips/${tripId}/employees/${points[i].stop.employeeId}/pickup`, { status: "PickedUp" }); console.log(`  ${points[i].stop.name} picked up`); }
    }
  }
  console.log("Done – the bus is at the end of the planned path. Complete the trip in the app when you like.");
}

main().catch((e) => { console.error("\n✗ " + e.message); process.exit(1); });
