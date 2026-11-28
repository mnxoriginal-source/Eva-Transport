/**
 * Shared look of every Leaflet map (real dashboards and the public demos): tiles, dark filter and marker icons.
 * Imports Leaflet, so only import it from lazily loaded map components.
 */
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

// Fix default marker icon (bundled locally instead of a CDN)
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x, iconUrl: markerIcon, shadowUrl: markerShadow });

// Default: official OpenStreetMap tiles (free, attribution required, fair-use policy). Override for production traffic.
export const TILE_URL = import.meta.env.VITE_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
/** Dark-mode look for light tile sets (disable with VITE_MAP_DARK_FILTER=false when using a dark tile provider). */
export const DARK_FILTER = import.meta.env.VITE_MAP_DARK_FILTER !== "false";
export const TILE_ATTRIBUTION = import.meta.env.VITE_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
/** Initial viewport only (no data is invented); the map then fits the real positions. */
export const DEFAULT_CENTER: [number, number] = [Number(import.meta.env.VITE_MAP_DEFAULT_LAT ?? 30.0444), Number(import.meta.env.VITE_MAP_DEFAULT_LNG ?? 31.2357)];

export const VEHICLE_COLORS = { bus: "#ffc528", truck: "#38bdf8" } as const;

const glyph = {
  bus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#040707" stroke-width="2.5"><path d="M8 6v6m8-6v6M5 11h14M6 18h12a2 2 0 002-2V8a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2z"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="16.5" cy="18.5" r="1.5"/></svg>',
  truck: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#040707" stroke-width="2.5"><path d="M1 3h15v13H1zM16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/></svg>',
};

/**
 * A bus / truck marker. With a `heading` (degrees clockwise from north) a small arrow circles the vehicle and points
 * where it drives; the ring has class `eva-heading` so callers can rotate it later without rebuilding the icon.
 */
export const vehicleIcon = (kind: "bus" | "truck", stale = false, heading: number | null = null) => {
  const color = VEHICLE_COLORS[kind];
  const arrow = heading === null ? "" :
    `<div class="eva-heading" style="position:absolute;inset:0;transform:rotate(${heading}deg);transition:transform .3s linear;pointer-events:none">
       <div style="position:absolute;left:50%;top:-1px;transform:translateX(-50%);width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:9px solid ${color};filter:drop-shadow(0 0 2px #040707)"></div>
     </div>`;
  return new L.DivIcon({
    html: `<div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center">${arrow}
      <div style="background:${color};opacity:${stale ? 0.55 : 1};width:32px;height:32px;border-radius:8px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 12px ${kind === "bus" ? "rgba(255,197,40,0.5)" : "rgba(56,189,248,0.5)"}">${glyph[kind]}</div></div>`,
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
};

export const workerIcon = new L.DivIcon({
  html: `<div style="background:#22c55e;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 0 8px rgba(34,197,94,0.5)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5"><circle cx="12" cy="8" r="4"/><path d="M6 21v-2a4 4 0 014-4h4a4 4 0 014 4v2"/></svg></div>`,
  className: "",
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

export const pointIcon = (color: string) => new L.DivIcon({
  html: `<div style="background:${color};width:14px;height:14px;border-radius:50%;border:2px solid #040707"></div>`,
  className: "",
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});
