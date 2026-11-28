/**
 * Shared pieces of the public map demos: the Leaflet map with the same tiles / icons as the real dashboard map,
 * the moving vehicle (heading arrow, accuracy circle, growing trail), stop markers, controls and the Demo badge.
 * Loaded lazily (it pulls in Leaflet).
 */
import { MutableRefObject, ReactNode, useEffect, useMemo, useRef } from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import { Crosshair, LocateFixed, Minus, Pause, Play, Plus } from "lucide-react";
import { DARK_FILTER, TILE_ATTRIBUTION, TILE_URL, VEHICLE_COLORS, vehicleIcon, workerIcon } from "@/components/map/mapTheme";
import { useLanguage } from "@/contexts/LanguageContext";
import SafeMapUnmount from "@/components/map/SafeMapUnmount";
import type { LatLng } from "./geo";
import type { DemoRoute } from "./routes";
import type { SimFrame } from "./useSimulatedVehicle";

export type StopState = "passed" | "next" | "later" | "done";

const stopIcon = (state: StopState, size = 14) => new L.DivIcon({
  html: `<div class="eva-stop eva-stop-${state}" style="width:${size}px;height:${size}px"></div>`,
  className: "",
  iconSize: [size, size],
  iconAnchor: [size / 2, size / 2],
});

/** Vehicle marker, accuracy circle and actual trail, updated every animation frame from `frame` (no React renders). */
const VehicleLayer = ({ kind, frame, follow }: { kind: "bus" | "truck"; frame: MutableRefObject<SimFrame>; follow: boolean }) => {
  const map = useMap();
  const followRef = useRef(follow);
  followRef.current = follow;

  useEffect(() => {
    const color = VEHICLE_COLORS[kind];
    const f = frame.current;
    const trail = L.polyline(f.trail, { color, weight: 4, opacity: 0.9 }).addTo(map);
    const circle = L.circle(f.display, { radius: f.accuracy, color, weight: 1, fillColor: color, fillOpacity: 0.18, className: "eva-accuracy", interactive: false }).addTo(map);
    const marker = L.marker(f.display, { icon: vehicleIcon(kind, false, f.heading), zIndexOffset: 1000, keyboard: false }).addTo(map);
    let raf = 0;
    let trailLen = f.trail.length;
    let trailVersion = f.trailVersion;
    const tick = () => {
      const fr = frame.current;
      marker.setLatLng(fr.display);
      circle.setLatLng(fr.display);
      circle.setRadius(fr.accuracy);
      const ring = marker.getElement()?.querySelector<HTMLElement>(".eva-heading");
      if (ring) ring.style.transform = `rotate(${fr.heading}deg)`;
      if (fr.trailVersion !== trailVersion) { trailVersion = fr.trailVersion; trail.setLatLngs(fr.trail); trailLen = fr.trail.length; }
      else if (fr.trail.length !== trailLen) { for (let i = trailLen; i < fr.trail.length; i++) trail.addLatLng(fr.trail[i]); trailLen = fr.trail.length; }
      if (followRef.current) map.setView(fr.display, map.getZoom(), { animate: false });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); marker.remove(); circle.remove(); trail.remove(); };
  }, [map, kind, frame]);
  return null;
};

/** Hands the Leaflet map to the parent (for zoom / recenter buttons) and fits the initial view. */
const MapHandle = ({ onMap, fit, center, zoom }: { onMap: (m: L.Map) => void; fit: LatLng[]; center?: LatLng; zoom?: number }) => {
  const map = useMap();
  useEffect(() => {
    onMap(map);
    if (center) map.setView(center, zoom ?? 16, { animate: false });
    else if (fit.length > 1) map.fitBounds(L.latLngBounds(fit), { padding: [50, 50], maxZoom: 16, animate: false });
  }, [map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
};

interface DemoMapProps {
  route: DemoRoute;
  frame: MutableRefObject<SimFrame>;
  stopStates: StopState[];
  /** a stop drawn as the person's own pickup point (green person pin) */
  personStop?: number;
  personLabel?: string;
  follow: boolean;
  fit: LatLng[];
  onMap: (m: L.Map) => void;
  /** extra Leaflet layers drawn on the map (e.g. worker pins) */
  layers?: ReactNode;
  /** stops not to draw (e.g. the start of a pickup run is drawn by the caller) */
  hideStops?: number[];
  /** initial zoom when following the vehicle */
  zoom?: number;
  children?: ReactNode;
  className?: string;
}

export const DemoMap = ({ route, frame, stopStates, personStop, personLabel, follow, fit, onMap, layers, hideStops, zoom, children, className }: DemoMapProps) => {
  const { language } = useLanguage();
  const planned = useMemo(() => route.path.points, [route]);
  return (
    <div className={`relative isolate overflow-hidden rounded-2xl border border-border/30 ${className ?? ""}`}>
      <MapContainer center={fit[0] ?? planned[0]} zoom={14} zoomControl={false} attributionControl className="h-full w-full" scrollWheelZoom={false}>
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} className={DARK_FILTER ? "eva-map-tiles" : undefined} />
        <SafeMapUnmount />
        <MapHandle onMap={onMap} fit={follow ? [] : fit} center={follow ? frame.current.display : undefined} zoom={zoom} />
        <Polyline positions={planned} pathOptions={{ color: VEHICLE_COLORS[route.vehicle], weight: 3, opacity: 0.55, dashArray: "6 8" }} />
        {layers}
        {route.stops.map((s, i) => hideStops?.includes(i) ? null : (i === personStop ? (
          <Marker key={i} position={[s.lat, s.lng]} icon={workerIcon} zIndexOffset={500}>
            <Tooltip permanent direction="top" offset={[0, -12]} className="eva-demo-label">{personLabel}</Tooltip>
          </Marker>
        ) : (
          <Marker key={`${i}-${stopStates[i]}`} position={[s.lat, s.lng]} icon={stopIcon(stopStates[i] ?? "later")}>
            <Tooltip direction="top" offset={[0, -8]}>{s.name[language]}</Tooltip>
          </Marker>
        )))}
        <VehicleLayer kind={route.vehicle} frame={frame} follow={follow} />
      </MapContainer>
      {children}
    </div>
  );
};

export const DemoBadge = () => {
  const { t } = useLanguage();
  return (
    <div className="absolute top-3 start-3 z-[1000] rounded-md bg-warning text-[#040707] px-2 py-1 text-[11px] font-bold shadow" data-testid="demo-badge">
      {t("demo.badge")}
    </div>
  );
};

interface ControlsProps {
  playing: boolean;
  onPlay: () => void;
  multiplier: number;
  onMultiplier: (m: number) => void;
  follow: boolean;
  onFollow: () => void;
  onRecenter: () => void;
  map: L.Map | null;
  /** playback speeds offered (default 1× and 4×) */
  speeds?: number[];
}

const btn = "h-8 min-w-8 px-2 rounded-lg bg-card/90 border border-border/60 text-foreground hover:bg-secondary flex items-center justify-center text-xs font-semibold backdrop-blur";

export const DemoControls = ({ playing, onPlay, multiplier, onMultiplier, follow, onFollow, onRecenter, map, speeds = [1, 4] }: ControlsProps) => {
  const { t } = useLanguage();
  return (
    <div className="absolute bottom-3 start-3 z-[1000] flex flex-wrap items-center gap-1.5" dir="ltr">
      <button type="button" className={btn} onClick={onPlay} aria-label={playing ? t("demo.pause") : t("demo.play")} title={playing ? t("demo.pause") : t("demo.play")}>
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>
      <div className="flex rounded-lg overflow-hidden border border-border/60" role="group" aria-label={t("demo.speedUp")}>
        {speeds.map((m) => (
          <button key={m} type="button" onClick={() => onMultiplier(m)} aria-pressed={multiplier === m}
            className={`h-8 px-2 text-xs font-semibold backdrop-blur ${multiplier === m ? "bg-primary text-primary-foreground" : "bg-card/90 text-foreground hover:bg-secondary"}`}>
            {m}×
          </button>
        ))}
      </div>
      <button type="button" className={`${btn} ${follow ? "!bg-primary !text-primary-foreground" : ""}`} onClick={onFollow} aria-pressed={follow} aria-label={t("demo.follow")} title={t("demo.follow")}>
        <LocateFixed className="w-4 h-4" />
      </button>
      <button type="button" className={btn} onClick={onRecenter} aria-label={t("demo.recenter")} title={t("demo.recenter")}><Crosshair className="w-4 h-4" /></button>
      <button type="button" className={btn} onClick={() => map?.zoomIn()} aria-label={t("demo.zoomIn")} title={t("demo.zoomIn")}><Plus className="w-4 h-4" /></button>
      <button type="button" className={btn} onClick={() => map?.zoomOut()} aria-label={t("demo.zoomOut")} title={t("demo.zoomOut")}><Minus className="w-4 h-4" /></button>
    </div>
  );
};
