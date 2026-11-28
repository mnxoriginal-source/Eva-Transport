import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import { DARK_FILTER, DEFAULT_CENTER, TILE_ATTRIBUTION, TILE_URL, pointIcon, vehicleIcon, workerIcon } from "@/components/map/mapTheme";
import { useQuery } from "@tanstack/react-query";
import { Expand, Loader2, LocateFixed, Minus, Plus, SatelliteDish } from "lucide-react";
import { useLanguage, TranslationKey } from "@/contexts/LanguageContext";
import { api, qs } from "@/lib/api";
import { formatDateTime, timeAgo } from "@/lib/format";
import { onRealtime } from "@/lib/realtime";
import type { MapDataDto, VehicleLocationDto, VehicleMapDto, VehicleType } from "@/lib/types";
import { addLivePoint, LiveTrails, mergeLiveTrails } from "@/components/map/liveTrail";
import SafeMapUnmount from "@/components/map/SafeMapUnmount";
import { bearing } from "@/demo/geo";
import { pickupStatusKey } from "@/lib/labels";

const STALE_MS = 10 * 60 * 1000;

/** Fits the map to the real data the first time it arrives. */
const FitToData = ({ points }: { points: [number, number][] }) => {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || points.length === 0) return;
    done.current = true;
    if (points.length === 1) map.setView(points[0], 14);
    else map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
  }, [points, map]);
  return null;
};

/** A vehicle marker that glides from its previous position to the new one and points in its driving direction. */
const AnimatedVehicle = ({ position, heading, kind, stale, children }: { position: [number, number]; heading: number | null; kind: "bus" | "truck"; stale: boolean; children: React.ReactNode }) => {
  const ref = useRef<L.Marker>(null);
  const shown = useRef<[number, number]>(position);
  const hasHeading = heading !== null;
  const icon = useMemo(() => vehicleIcon(kind, stale, hasHeading ? 0 : null), [kind, stale, hasHeading]);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const from = shown.current, to = position;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 1000);
      shown.current = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
      m.setLatLng(shown.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [position[0], position[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const ring = ref.current?.getElement()?.querySelector<HTMLElement>(".eva-heading");
    if (ring && heading !== null) ring.style.transform = `rotate(${heading}deg)`;
  }, [heading, icon]);
  return <Marker ref={ref} position={shown.current} icon={icon}>{children}</Marker>;
};

/** Keeps the followed vehicle in the centre. */
const Follow = ({ target }: { target: [number, number] | null }) => {
  const map = useMap();
  useEffect(() => { if (target) map.panTo(target, { animate: true, duration: 1 }); }, [map, target?.[0], target?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
};

interface Props {
  showWorkers?: boolean;
  showBuses?: boolean;
  showTrucks?: boolean;
  height?: string;
  companyId?: number;
  /** offers a "Follow" button for this vehicle (the worker's bus, or the driver's own vehicle) */
  followVehicle?: { type: VehicleType; id: number } | null;
  followLabel?: TranslationKey;
  /** shown at the top of the map (e.g. the worker's "Your bus arrives in ~X min") */
  overlay?: React.ReactNode;
}

const LiveMap = ({ showWorkers = true, showBuses = true, showTrucks = true, height = "h-[300px] sm:h-[400px] lg:h-[500px]", companyId, followVehicle, followLabel = "map.followMe", overlay }: Props) => {
  const { t, language } = useLanguage();
  const q = useQuery({
    queryKey: ["map", companyId],
    queryFn: () => api.get<MapDataDto>(`/api/locations/map${qs({ companyId })}`),
    refetchInterval: 60_000,
  });

  // Live positions pushed over SignalR override the last fetched snapshot.
  const [live, setLive] = useState<Record<string, VehicleLocationDto>>({});
  // ... and extend their trip's actual path at once (the next refetch includes them, so the trails are reset then).
  const [trails, setTrails] = useState<LiveTrails>({});
  useEffect(() => onRealtime<VehicleLocationDto>("location", (l) => {
    setLive((s) => ({ ...s, [`${l.vehicleType}-${l.vehicleId}`]: l }));
    setTrails((tr) => addLivePoint(tr, l));
  }), []);
  useEffect(() => { setTrails({}); }, [q.dataUpdatedAt]);
  const [map, setMap] = useState<L.Map | null>(null);
  const [follow, setFollow] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { const h = setInterval(() => tick((x) => x + 1), 30_000); return () => clearInterval(h); }, []);

  const vehicles: VehicleMapDto[] = useMemo(() => (q.data?.vehicles ?? []).map((v) => {
    const l = live[`${v.vehicleType}-${v.vehicleId}`];
    if (!l || (v.lastLocationAt && new Date(l.recordedAt) < new Date(v.lastLocationAt))) return v;
    return { ...v, latitude: l.latitude, longitude: l.longitude, speedKmh: l.speedKmh, lastLocationAt: l.recordedAt, hasLocation: true, currentTripStatus: l.tripStatus ?? v.currentTripStatus };
  }).filter((v) => (v.vehicleType === "Bus" ? showBuses : showTrucks)), [q.data, live, showBuses, showTrucks]);

  const pickups = useMemo(() => (showWorkers ? q.data?.pickups ?? [] : []), [showWorkers, q.data]);
  const routes = useMemo(() => mergeLiveTrails((q.data?.routes ?? []).filter((r) => (r.vehicleType === "Bus" ? showBuses : showTrucks)), trails), [q.data, showBuses, showTrucks, trails]);
  /** driving direction: from the live GPS heading, else from the last two points of the vehicle's trip trail */
  const headingOf = (v: VehicleMapDto): number | null => {
    const l = live[`${v.vehicleType}-${v.vehicleId}`];
    if (l?.heading !== null && l?.heading !== undefined) return l.heading;
    const r = routes.find((x) => x.vehicleType === v.vehicleType && x.tripId === v.currentTripId);
    const a = r?.actualPath;
    if (!a || a.length < 2) return null;
    const p = a[a.length - 2], q2 = a[a.length - 1];
    return p.latitude === q2.latitude && p.longitude === q2.longitude ? null : bearing([p.latitude, p.longitude], [q2.latitude, q2.longitude]);
  };
  const located = vehicles.filter((v) => v.hasLocation && v.latitude !== null && v.longitude !== null);
  const missing = vehicles.length - located.length;

  const followed = followVehicle ? located.find((v) => v.vehicleType === followVehicle.type && v.vehicleId === followVehicle.id) ?? null : null;
  const fitPoints = useMemo<[number, number][]>(() => [
    ...located.map((v) => [v.latitude!, v.longitude!] as [number, number]),
    ...pickups.map((p) => [p.latitude, p.longitude] as [number, number]),
    ...routes.flatMap((r) => r.plannedPath.map((p) => [p.latitude, p.longitude] as [number, number])),
  ], [located, pickups, routes]);

  return (
    <div className={`${height} rounded-xl overflow-hidden border border-border/30 relative z-0 isolate`}>
      <MapContainer center={DEFAULT_CENTER} zoom={12} className="h-full w-full" zoomControl={false} ref={setMap}>
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} className={DARK_FILTER ? "eva-map-tiles" : undefined} />
        <SafeMapUnmount />
        <FitToData points={fitPoints} />
        {follow && <Follow target={followed ? [followed.latitude!, followed.longitude!] : null} />}
        {routes.map((r) => (
          <Polyline key={`plan-${r.vehicleType}-${r.tripId}`} positions={r.plannedPath.map((p) => [p.latitude, p.longitude] as [number, number])}
            pathOptions={{ color: r.vehicleType === "Bus" ? "#ffc528" : "#38bdf8", weight: 3, opacity: 0.5, dashArray: "6 8" }} />
        ))}
        {routes.filter((r) => r.actualPath.length > 1).map((r) => (
          <Polyline key={`act-${r.vehicleType}-${r.tripId}`} positions={r.actualPath.map((p) => [p.latitude, p.longitude] as [number, number])}
            pathOptions={{ color: r.vehicleType === "Bus" ? "#ffc528" : "#38bdf8", weight: 4, opacity: 0.9 }} />
        ))}
        {routes.flatMap((r) => [r.plannedPath[0], r.plannedPath[r.plannedPath.length - 1]].filter(Boolean).map((p, i) => (
          <Marker key={`${r.vehicleType}-${r.tripId}-${i}`} position={[p!.latitude, p!.longitude]} icon={pointIcon(i === 0 ? "#a3a3a3" : "#ef4444")}>
            <Popup><strong>{p!.name ?? (i === 0 ? t("field.start") : t("field.destination"))}</strong><br />#{r.tripId} · {t(`tripStatus.${r.status}` as TranslationKey)}</Popup>
          </Marker>
        )))}
        {located.map((v) => {
          const stale = !v.lastLocationAt || Date.now() - new Date(v.lastLocationAt).getTime() > STALE_MS;
          return (
            <AnimatedVehicle key={`${v.vehicleType}-${v.vehicleId}`} position={[v.latitude!, v.longitude!]} heading={headingOf(v)} kind={v.vehicleType === "Bus" ? "bus" : "truck"} stale={stale}>
              <Popup>
                <div className="text-sm">
                  <strong>{v.plateNumber}</strong>{v.companyName ? ` · ${v.companyName}` : ""}
                  <br />{t("field.status")}: {v.currentTripStatus ? t(`tripStatus.${v.currentTripStatus}` as TranslationKey) : v.isActive ? t("common.active") : t("common.inactive")}
                  {v.driverName && <><br />{t("field.driver")}: {v.driverName}</>}
                  {v.speedKmh !== null && <><br />{t("map.speed")}: {Math.round(v.speedKmh)} {t("demo.hud.kmh")}</>}
                  <br />{t("map.lastUpdate")}: {formatDateTime(v.lastLocationAt, language)} ({timeAgo(v.lastLocationAt, language)})
                  {stale && <><br /><em>{t("map.stale")}</em></>}
                </div>
              </Popup>
            </AnimatedVehicle>
          );
        })}
        {pickups.map((p) => (
          <Marker key={`p-${p.employeeId}`} position={[p.latitude, p.longitude]} icon={workerIcon}>
            <Popup><strong>{p.name}</strong><br />{p.pickupLocation}{p.pickupStatus && <><br />{t(pickupStatusKey[p.pickupStatus])}</>}</Popup>
          </Marker>
        ))}
      </MapContainer>

      {q.isLoading && (
        <div className="absolute inset-0 z-[1000] flex items-center justify-center bg-background/40 text-sm"><Loader2 className="w-5 h-5 animate-spin me-2" />{t("common.loading")}</div>
      )}
      {q.isError && (
        <div className="absolute top-3 inset-x-3 z-[1000] glass-card p-2 text-xs text-destructive">{t("common.error")}</div>
      )}
      {missing > 0 && (
        <div className="absolute top-3 end-3 z-[1000] glass-card p-2 text-xs flex items-center gap-2 max-w-[70%]" title={vehicles.filter((v) => !v.hasLocation).map((v) => v.plateNumber).join(", ")}>
          <SatelliteDish className="w-3.5 h-3.5 text-warning shrink-0" /> {missing} {t("map.noGps")}
        </div>
      )}

      {/* Map buttons: zoom, fit everything, follow */}
      <div className="absolute top-3 start-3 z-[1000] flex flex-col gap-1.5">
        {([[Plus, "map.zoomIn", () => map?.zoomIn()], [Minus, "map.zoomOut", () => map?.zoomOut()],
          [Expand, "map.fitAll", () => { setFollow(false); if (!map || !fitPoints.length) return; if (fitPoints.length === 1) map.setView(fitPoints[0], 15); else map.fitBounds(L.latLngBounds(fitPoints), { padding: [40, 40], maxZoom: 15 }); }]] as const)
          .map(([Icon, key, run]) => (
            <button key={key} type="button" onClick={run} aria-label={t(key)} title={t(key)}
              className="h-8 w-8 rounded-lg bg-card/90 border border-border/60 hover:bg-secondary flex items-center justify-center backdrop-blur"><Icon className="w-4 h-4" /></button>
          ))}
        {followVehicle && (
          <button type="button" onClick={() => setFollow((f) => !f)} aria-pressed={follow} disabled={!followed} aria-label={t(followLabel)} title={followed ? t(followLabel) : t("map.followNoGps")}
            className={`h-8 w-8 rounded-lg border flex items-center justify-center backdrop-blur disabled:opacity-40 ${follow ? "bg-primary text-primary-foreground border-primary" : "bg-card/90 border-border/60 hover:bg-secondary"}`}>
            <LocateFixed className="w-4 h-4" />
          </button>
        )}
      </div>

      {overlay && <div className="absolute top-3 inset-x-14 z-[1000] flex justify-center pointer-events-none"><div className="pointer-events-auto">{overlay}</div></div>}

      {/* Legend overlay */}
      <div className="absolute bottom-3 start-3 sm:bottom-4 sm:start-4 glass-card p-2 sm:p-3 z-[1000] text-xs space-y-1.5">
        {showBuses && <div className="flex items-center gap-2"><div className="w-3 h-3 rounded bg-primary" /><span>{t("map.buses")}</span></div>}
        {showTrucks && <div className="flex items-center gap-2"><div className="w-3 h-3 rounded bg-sky-400" /><span>{t("map.trucks")}</span></div>}
        {showWorkers && <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-success" /><span>{t("map.workers")}</span></div>}
        <div className="flex items-center gap-2"><div className="w-6 h-0.5 bg-primary" /><span>{t("map.actual")}</span></div>
        <div className="flex items-center gap-2"><div className="w-6 h-0 border-t-2 border-dashed border-primary/60" /><span>{t("map.planned")}</span></div>
      </div>
    </div>
  );
};

export default LiveMap;
