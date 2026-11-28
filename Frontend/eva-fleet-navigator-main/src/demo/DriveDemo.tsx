/**
 * Generic map demo: one simulated vehicle on a real route, with the HUD (plate, driver, speed, GPS fix age,
 * next stop + ETA countdown, progress), the controls and the Demo badge. The role demos add their own side panel,
 * map layers, overlays and event handling through render props.
 */
import { ReactNode, useCallback, useMemo, useRef, useState } from "react";
import type L from "leaflet";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Bus, Gauge, SatelliteDish, Truck } from "lucide-react";
import { TranslationKey, useLanguage } from "@/contexts/LanguageContext";
import { DemoBadge, DemoControls, DemoMap, StopState } from "./DemoMap";
import { formatMmSs, steadyEta, type LatLng } from "./geo";
import { DemoRoute, DemoRouteId, loadRoute } from "./routes";
import type { SimEvent, SimStop, VehicleSim } from "./sim";
import { SimSnapshot, prefersReducedMotion, useSimulatedVehicle } from "./useSimulatedVehicle";

export interface DriveContext {
  route: DemoRoute;
  sim: VehicleSim;
  snapshot: SimSnapshot;
  stopStates: StopState[];
  /** clock time (HH:MM) `offset` simulated seconds from now */
  clock: (offset?: number) => string;
  /** clock time of a simulated instant */
  clockAt: (simT: number) => string;
  /** simulated time each stop was reached in the current lap */
  reachedAt: Record<number, number>;
  /** simulated time the current lap started */
  lapStart: number;
  toast: (text: string) => void;
  language: "en" | "ar";
}

interface Props {
  routeId: DemoRouteId;
  cruiseKmh: number;
  driverKey: TranslationKey;
  startStop?: number;
  endStop?: number;
  startDwell?: number;
  /** per-stop changes (dwell time, drive-through) */
  stopOptions?: (index: number) => Partial<SimStop>;
  defaultFollow?: boolean;
  followZoom?: number;
  speeds?: number[];
  defaultSpeed?: number;
  seed?: number;
  personStop?: number;
  personLabel?: string;
  hideStops?: number[];
  /** replaces the "next stop" line of the HUD */
  hudExtra?: (c: DriveContext) => ReactNode;
  side?: (c: DriveContext) => ReactNode;
  layers?: (c: DriveContext) => ReactNode;
  onEvent?: (e: SimEvent, c: DriveContext) => void;
  /** colour of a stop instead of the default passed / next / later */
  stopState?: (index: number, base: StopState, c: Omit<DriveContext, "stopStates">) => StopState;
}

const timeFmt = (lang: "en" | "ar") => ({ locale: lang === "ar" ? "ar-EG" : "en-GB", opts: { hour: "2-digit", minute: "2-digit" } as const });

const DriveDemo = (p: Props) => {
  const { t, language } = useLanguage();
  const route = useMemo(() => loadRoute(p.routeId), [p.routeId]);
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [playing, setPlaying] = useState(!reduced);
  const [multiplier, setMultiplier] = useState(p.defaultSpeed ?? 1);
  const [follow, setFollow] = useState(p.defaultFollow ?? false);
  const [toastText, setToastText] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();
  const clockStart = useRef(Date.now());
  const lapStart = useRef(0);
  const reachedAt = useRef<Record<number, number>>({});
  const countdown = useRef<{ value: number; t: number; stop: number } | null>(null);

  const startDistance = route.stops[p.startStop ?? 0].distance;
  const endDistance = route.stops[p.endStop ?? route.stops.length - 1].distance;
  const { stopOptions } = p;
  const simStops = useMemo<SimStop[]>(() => route.stops.map((s, i) => ({ distance: s.distance, kind: s.kind, ...stopOptions?.(i) })),
    [route, stopOptions]);

  const toast = useCallback((text: string) => {
    setToastText(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastText(null), 5000);
  }, []);

  const ctxRef = useRef<DriveContext | null>(null);
  const onEventProp = p.onEvent;
  const onEvent = useCallback((e: SimEvent) => {
    if (e.type === "arrive") reachedAt.current[e.stop] = e.t;
    if (e.type === "lap") { lapStart.current = e.t; reachedAt.current = {}; countdown.current = null; }
    if (ctxRef.current) onEventProp?.(e, ctxRef.current);
  }, [onEventProp]);

  const { sim, frame, snapshot, running } = useSimulatedVehicle({
    path: route.path, stops: simStops, cruiseKmh: p.cruiseKmh, startDistance, endDistance, loop: true, seed: p.seed ?? 5,
    startDwell: p.startDwell, playing, multiplier, containerRef: container, onEvent,
  });

  const { locale, opts } = timeFmt(language);
  const clockAt = (simT: number) => new Date(clockStart.current + simT * 1000).toLocaleTimeString(locale, opts);
  const base: Omit<DriveContext, "stopStates"> = {
    route, sim, snapshot, clock: (o = 0) => clockAt(snapshot.t + o), clockAt, reachedAt: reachedAt.current, lapStart: lapStart.current, toast, language,
  };
  const stopStates: StopState[] = route.stops.map((s, i) => {
    // standing at it → next; reached in this lap, before the start, or behind the vehicle → passed
    let st: StopState;
    if (snapshot.dwellingAt === i) st = "next";
    else if (reachedAt.current[i] !== undefined || s.distance <= startDistance + 0.5 || s.distance < snapshot.distance - 0.5) st = "passed";
    else st = i === snapshot.nextStop ? "next" : "later";
    return p.stopState ? p.stopState(i, st, base) : st;
  });
  const ctx: DriveContext = { ...base, stopStates };
  ctxRef.current = ctx;

  // next stop + steady countdown to it
  const nextIdx = snapshot.dwellingAt ?? Math.min(snapshot.nextStop, route.stops.length - 1);
  if (!countdown.current || countdown.current.stop !== nextIdx) countdown.current = null;
  if (!countdown.current || countdown.current.t !== snapshot.t) {
    const c = steadyEta(countdown.current, sim.etaTo(route.stops[nextIdx].distance), snapshot.t);
    countdown.current = c ? { ...c, stop: nextIdx } : null;
  }
  const nextEta = snapshot.dwellingAt !== null ? 0 : countdown.current?.value ?? null;
  const progress = Math.round(((snapshot.distance - startDistance) / (endDistance - startDistance)) * 100);

  const fit = useMemo<LatLng[]>(() => route.stops.slice(p.startStop ?? 0, (p.endStop ?? route.stops.length - 1) + 1).map((s) => [s.lat, s.lng] as LatLng), [route, p.startStop, p.endStop]);
  const recenter = () => {
    if (follow && map) map.setView(frame.current.display, map.getZoom());
    else map?.fitBounds(fit, { padding: [50, 50], maxZoom: 16 });
  };

  const VehicleIcon = route.vehicle === "bus" ? Bus : Truck;
  const hud = (
    <div className="glass-card p-3 text-xs space-y-2 w-full sm:w-64" data-testid="demo-hud">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-sm"><VehicleIcon className="w-4 h-4 text-primary" /> {route.plate[language]}</span>
        <span className="text-muted-foreground truncate">{t("demo.hud.driver")}: {t(p.driverKey)}</span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1"><Gauge className="w-3.5 h-3.5 text-muted-foreground" /> <b className="tabular-nums">{Math.round(snapshot.speedKmh)}</b> {t("demo.hud.kmh")}</span>
        <span className="inline-flex items-center gap-1 text-muted-foreground"><SatelliteDish className="w-3.5 h-3.5" /> {t("demo.hud.fix").replace("{s}", String(Math.max(1, Math.ceil(snapshot.fixAge))))}</span>
      </div>
      {p.hudExtra?.(ctx)}
      <div className="rounded-lg bg-primary/10 border border-primary/30 p-2">
        <p className="text-muted-foreground">{snapshot.dwellingAt !== null ? t("demo.hud.atStop") : t("demo.hud.next")}</p>
        <p className="font-semibold truncate">{route.stops[nextIdx].name[language]}</p>
        {snapshot.dwellingAt === null && (
          <p className="text-lg font-display font-bold tabular-nums text-primary" data-testid="demo-eta">
            {nextEta === null ? "--:--" : formatMmSs(nextEta)}
          </p>
        )}
      </div>
      <div>
        <div className="flex justify-between text-muted-foreground mb-1"><span>{t("demo.hud.progress")}</span><span className="tabular-nums">{Math.max(0, Math.min(100, progress))}%</span></div>
        <div className="h-1.5 rounded-full bg-secondary overflow-hidden"><div className="h-full bg-primary transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} /></div>
      </div>
    </div>
  );

  const side = p.side?.(ctx);
  return (
    <div ref={container} className={`relative z-10 grid gap-4 ${side ? "lg:grid-cols-[1fr_16rem]" : ""}`}>
      <div className="space-y-3 min-w-0">
        <DemoMap route={route} frame={frame} stopStates={stopStates} personStop={p.personStop} personLabel={p.personLabel} hideStops={p.hideStops}
          follow={follow} zoom={p.followZoom} fit={fit} onMap={setMap} layers={p.layers?.(ctx)} className="h-[340px] sm:h-[440px]">
          <DemoBadge />
          <div className="absolute top-3 end-3 z-[1000] hidden sm:block">{hud}</div>
          <AnimatePresence>
            {toastText && (
              <motion.div key={toastText} initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}
                className="absolute top-12 start-3 z-[1001] glass-card px-3 py-2 flex items-center gap-2 text-xs font-medium max-w-[70%] sm:max-w-[45%]" role="status">
                <Bell className="w-4 h-4 text-primary shrink-0" /> {toastText}
              </motion.div>
            )}
          </AnimatePresence>
          {!running && !playing && reduced && (
            <div className="absolute inset-x-3 bottom-14 z-[1000] glass-card p-2 text-xs">{t("demo.reducedMotion")}</div>
          )}
          <DemoControls playing={playing} onPlay={() => setPlaying((v) => !v)} multiplier={multiplier} onMultiplier={setMultiplier} speeds={p.speeds}
            follow={follow} onFollow={() => setFollow((f) => !f)} onRecenter={recenter} map={map} />
        </DemoMap>
        <div className="sm:hidden">{hud}</div>
      </div>
      {side && <aside className="glass-card p-4 text-sm h-fit space-y-4">{side}</aside>}
    </div>
  );
};

export default DriveDemo;
