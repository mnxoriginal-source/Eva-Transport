#!/usr/bin/env node
/**
 * Builds the demo routes in src/demo/routes/*.json from real Cairo streets.
 * Run ONCE in development (needs internet):   node scripts/build-demo-routes.mjs
 * The app never calls OSRM at runtime – it only reads the JSON files this script writes.
 *
 * For each route the public OSRM demo server returns the driving path along real roads. Every stop is then moved to
 * the nearest point of that path, so stops always lie exactly on the polyline.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "demo", "routes");
const OSRM = "https://router.project-osrm.org/route/v1/driving";

/** kind "stop" = pickup stop / delivery point, "checkpoint" = truck checkpoint, "start" / "end". */
// The route is requested only through the "via" points (start, end and any point needed to pick the right road), so it
// follows the natural driving path. The other stops are street points OSRM reported along that path (step names),
// so their names are the real streets the bus/truck drives on. Every stop must end up within 150 m of the path.
const ROUTES = [
  {
    id: "bus-nasr-heliopolis",
    vehicle: "bus",
    plate: "ق ب ع 1234",
    plateEn: "BUS 1234",
    stops: [
      { kind: "start", via: true, en: "Youssef Abbas St, Nasr City", ar: "شارع يوسف عباس، مدينة نصر", lat: 30.05443, lng: 31.32475 },
      { kind: "stop", en: "Abbas El Akkad St", ar: "شارع عباس العقاد", lat: 30.06176, lng: 31.33718 },
      { kind: "stop", via: true, en: "Rabaa El Adawiya", ar: "رابعة العدوية", lat: 30.07172, lng: 31.33705 },
      { kind: "stop", en: "Ahmed Tayseer St", ar: "شارع أحمد تيسير", lat: 30.07608, lng: 31.32726 },
      { kind: "stop", en: "El Sayed El Merghany St", ar: "شارع السيد الميرغني", lat: 30.08450, lng: 31.32908 },
      { kind: "end", via: true, en: "Roxy, El Seil St", ar: "روكسي، شارع السيل", lat: 30.09290, lng: 31.31475 },
    ],
  },
  {
    id: "bus-maadi-smart-village",
    vehicle: "bus",
    plate: "ق ب ع 5678",
    plateEn: "BUS 5678",
    stops: [
      { kind: "start", via: true, en: "Corniche St, New Maadi", ar: "شارع الكورنيش، المعادي الجديدة", lat: 29.97758, lng: 31.31273 },
      { kind: "stop", en: "Ring Road at Carrefour Maadi", ar: "الدائري عند كارفور المعادي", lat: 29.98543, lng: 31.31379 },
      { kind: "stop", en: "El Moneeb Bridge", ar: "كوبري المنيب", lat: 29.99233, lng: 31.23679 },
      { kind: "stop", en: "Sahrawy El Ahram Axis", ar: "محور صحاري الأهرام", lat: 29.99899, lng: 31.09448 },
      { kind: "stop", en: "Cairo–Alexandria Desert Road", ar: "طريق القاهرة الإسكندرية الصحراوي", lat: 30.02314, lng: 31.07656 },
      { kind: "end", via: true, en: "Smart Village", ar: "القرية الذكية", lat: 30.07194, lng: 31.01852 },
    ],
  },
  {
    id: "truck-october-ring-road",
    vehicle: "truck",
    plate: "ن ق ل 9012",
    plateEn: "TRK 9012",
    stops: [
      { kind: "start", via: true, en: "Industrial zone, 6th of October", ar: "المنطقة الصناعية، 6 أكتوبر", lat: 29.92483, lng: 30.88516 },
      { kind: "checkpoint", en: "Gamal Abdel Nasser St", ar: "شارع جمال عبد الناصر", lat: 29.95770, lng: 30.89419 },
      { kind: "checkpoint", en: "26th of July Corridor", ar: "محور 26 يوليو", lat: 29.99743, lng: 30.96414 },
      { kind: "checkpoint", en: "Ahmed Orabi Axis", ar: "محور أحمد عرابي", lat: 30.06508, lng: 31.15490 },
      { kind: "end", via: true, en: "Warehouse by the Ring Road, Warraq", ar: "مخزن بجوار الطريق الدائري، الوراق", lat: 30.09638, lng: 31.19957 },
    ],
  },
];

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
const dist = (a, b) => {
  const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const round = (x) => Math.round(x * 1e6) / 1e6;

for (const route of ROUTES) {
  const coords = route.stops.filter((s) => s.via).map((s) => `${s.lng},${s.lat}`).join(";");
  const res = await fetch(`${OSRM}/${coords}?overview=full&geometries=geojson&steps=false`, { headers: { "User-Agent": "eva-demo-route-builder" } });
  if (!res.ok) throw new Error(`${route.id}: OSRM ${res.status}`);
  const data = await res.json();
  if (data.code !== "Ok") throw new Error(`${route.id}: ${data.code} ${data.message ?? ""}`);
  const path = data.routes[0].geometry.coordinates.map(([lng, lat]) => [round(lat), round(lng)]);

  // Snap each stop to the nearest path point, searching forward so stops stay in order along the route.
  let from = 0;
  const stops = route.stops.map((s, i) => {
    let best = from, bestD = Infinity;
    for (let k = from; k < path.length; k++) {
      const d = dist(path[k], [s.lat, s.lng]);
      if (d < bestD) { bestD = d; best = k; }
    }
    if (i === route.stops.length - 1) best = path.length - 1;
    if (i === 0) best = 0;
    from = best;
    if (i > 0 && i < route.stops.length - 1 && bestD > 150) throw new Error(`${route.id}: stop "${s.en}" is ${Math.round(bestD)} m from the route`);
    console.log(`  ${route.id} #${i} ${s.en.padEnd(36)} ${Math.round(bestD)} m from the route`);
    return { kind: s.kind, name: { en: s.en, ar: s.ar }, lat: path[best][0], lng: path[best][1], index: best };
  });

  const distanceM = Math.round(data.routes[0].distance);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${route.id}.json`), JSON.stringify({
    id: route.id, vehicle: route.vehicle, plate: { en: route.plateEn, ar: route.plate },
    source: "OpenStreetMap data via the OSRM demo server, generated by scripts/build-demo-routes.mjs",
    distanceM, durationS: Math.round(data.routes[0].duration), stops, path,
  }) + "\n");
  console.log(`✓ ${route.id}: ${path.length} points, ${(distanceM / 1000).toFixed(1)} km, ${stops.length} stops`);
  await new Promise((r) => setTimeout(r, 1200)); // be polite to the free demo server
}
