import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import { DARK_FILTER, DEFAULT_CENTER, TILE_ATTRIBUTION, TILE_URL, pointIcon, vehicleIcon, workerIcon } from "@/components/map/mapTheme";
import { useQuery } from "@tanstack/react-query";
import { Loader2, SatelliteDish } from "lucide-react";
import { useLanguage, TranslationKey } from "@/contexts/LanguageContext";
import { api, qs } from "@/lib/api";
import { formatDateTime, timeAgo } from "@/lib/format";
import { onRealtime } from "@/lib/realtime";
import type { MapDataDto, VehicleLocationDto, VehicleMapDto } from "@/lib/types";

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

interface Props {
  showWorkers?: boolean;
  showBuses?: boolean;
  showTrucks?: boolean;
  height?: string;
  companyId?: number;
}

const LiveMap = ({ showWorkers = true, showBuses = true, showTrucks = true, height = "h-[300px] sm:h-[400px] lg:h-[500px]", companyId }: Props) => {
  const { t, language } = useLanguage();
  const q = useQuery({
    queryKey: ["map", companyId],
    queryFn: () => api.get<MapDataDto>(`/api/locations/map${qs({ companyId })}`),
    refetchInterval: 60_000,
  });

  // Live positions pushed over SignalR override the last fetched snapshot.
  const [live, setLive] = useState<Record<string, VehicleLocationDto>>({});
  useEffect(() => onRealtime<VehicleLocationDto>("location", (l) => setLive((s) => ({ ...s, [`${l.vehicleType}-${l.vehicleId}`]: l }))), []);
  const [, tick] = useState(0);
  useEffect(() => { const h = setInterval(() => tick((x) => x + 1), 30_000); return () => clearInterval(h); }, []);

  const vehicles: VehicleMapDto[] = useMemo(() => (q.data?.vehicles ?? []).map((v) => {
    const l = live[`${v.vehicleType}-${v.vehicleId}`];
    if (!l || (v.lastLocationAt && new Date(l.recordedAt) < new Date(v.lastLocationAt))) return v;
    return { ...v, latitude: l.latitude, longitude: l.longitude, speedKmh: l.speedKmh, lastLocationAt: l.recordedAt, hasLocation: true, currentTripStatus: l.tripStatus ?? v.currentTripStatus };
  }).filter((v) => (v.vehicleType === "Bus" ? showBuses : showTrucks)), [q.data, live, showBuses, showTrucks]);

  const pickups = useMemo(() => (showWorkers ? q.data?.pickups ?? [] : []), [showWorkers, q.data]);
  const routes = useMemo(() => (q.data?.routes ?? []).filter((r) => (r.vehicleType === "Bus" ? showBuses : showTrucks)), [q.data, showBuses, showTrucks]);
  const located = vehicles.filter((v) => v.hasLocation && v.latitude !== null && v.longitude !== null);
  const missing = vehicles.length - located.length;

  const fitPoints = useMemo<[number, number][]>(() => [
    ...located.map((v) => [v.latitude!, v.longitude!] as [number, number]),
    ...pickups.map((p) => [p.latitude, p.longitude] as [number, number]),
    ...routes.flatMap((r) => r.plannedPath.map((p) => [p.latitude, p.longitude] as [number, number])),
  ], [located, pickups, routes]);

  return (
    <div className={`${height} rounded-xl overflow-hidden border border-border/30 relative z-0 isolate`}>
      <MapContainer center={DEFAULT_CENTER} zoom={12} className="h-full w-full" zoomControl={false}>
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} className={DARK_FILTER ? "eva-map-tiles" : undefined} />
        <FitToData points={fitPoints} />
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
            <Marker key={`${v.vehicleType}-${v.vehicleId}`} position={[v.latitude!, v.longitude!]} icon={vehicleIcon(v.vehicleType === "Bus" ? "bus" : "truck", stale)}>
              <Popup>
                <div className="text-sm">
                  <strong>{v.plateNumber}</strong>{v.companyName ? ` · ${v.companyName}` : ""}
                  <br />{t("field.status")}: {v.currentTripStatus ? t(`tripStatus.${v.currentTripStatus}` as TranslationKey) : v.isActive ? t("common.active") : t("common.inactive")}
                  {v.driverName && <><br />{t("field.driver")}: {v.driverName}</>}
                  {v.speedKmh !== null && <><br />{t("map.speed")}: {Math.round(v.speedKmh)} km/h</>}
                  <br />{t("map.lastUpdate")}: {formatDateTime(v.lastLocationAt, language)} ({timeAgo(v.lastLocationAt, language)})
                  {stale && <><br /><em>{t("map.stale")}</em></>}
                </div>
              </Popup>
            </Marker>
          );
        })}
        {pickups.map((p) => (
          <Marker key={`p-${p.employeeId}`} position={[p.latitude, p.longitude]} icon={workerIcon}>
            <Popup><strong>{p.name}</strong><br />{p.pickupLocation}{p.pickupStatus && <><br />{p.pickupStatus}</>}</Popup>
          </Marker>
        ))}
      </MapContainer>

      {q.isLoading && (
        <div className="absolute inset-0 z-[1000] flex items-center justify-center bg-background/40 text-sm"><Loader2 className="w-5 h-5 animate-spin mr-2" />{t("common.loading")}</div>
      )}
      {q.isError && (
        <div className="absolute top-3 left-3 right-3 z-[1000] glass-card p-2 text-xs text-destructive">{t("common.error")}</div>
      )}
      {missing > 0 && (
        <div className="absolute top-3 right-3 z-[1000] glass-card p-2 text-xs flex items-center gap-2 max-w-[70%]" title={vehicles.filter((v) => !v.hasLocation).map((v) => v.plateNumber).join(", ")}>
          <SatelliteDish className="w-3.5 h-3.5 text-warning shrink-0" /> {missing} {t("map.noGps")}
        </div>
      )}

      {/* Legend overlay */}
      <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 glass-card p-2 sm:p-3 z-[1000] text-xs space-y-1.5">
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
