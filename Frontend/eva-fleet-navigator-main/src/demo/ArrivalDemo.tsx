/**
 * Worker preview — "Watch your bus arrive": a bus drives along real Nasr City streets towards the worker's stop.
 * The map is centred on the worker's stop; the HUD counts down to it, a notification slides in 500 m before,
 * and the stop turns into "Picked up ✓" when the bus leaves it. Everything here is simulated (Demo badge).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type L from "leaflet";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Bus, CheckCircle2, Gauge, MapPin, SatelliteDish } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { DemoBadge, DemoControls, DemoMap, StopState } from "./DemoMap";
import { formatMmSs, steadyEta, type LatLng } from "./geo";
import { loadRoute } from "./routes";
import type { SimEvent, SimStop } from "./sim";
import { prefersReducedMotion, useSimulatedVehicle } from "./useSimulatedVehicle";

const ROUTE_ID = "bus-nasr-heliopolis";
/** Stops of that route: 0 Youssef Abbas · 1 Abbas El Akkad · 2 Rabaa · 3 Ahmed Tayseer (yours) · 4 El Merghany · 5 Roxy */
const START_STOP = 2;
const YOUR_STOP = 3;
const LAP_END_STOP = 4;
const CRUISE_KMH = 38;
const NEAR_METERS = 500;

interface TimelineEntry { id: number; at: number; text: string }

const ArrivalDemo = ({ showTimeline = false }: { showTimeline?: boolean }) => {
  const { t, language } = useLanguage();
  const route = useMemo(() => loadRoute(ROUTE_ID), []);
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [multiplier, setMultiplier] = useState(1);
  const [follow, setFollow] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pickedUp, setPickedUp] = useState(false);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const toasted = useRef(false);
  const clockStart = useRef(Date.now());
  /** simulated time when the current lap started, and the clock time each stop was reached in this lap */
  const lapStart = useRef(0);
  const reachedAt = useRef<Record<number, number>>({});
  const nextId = useRef(0);

  const yourStop = route.stops[YOUR_STOP];
  const startDistance = route.stops[START_STOP].distance;
  const endDistance = route.stops[LAP_END_STOP].distance;
  const simStops = useMemo<SimStop[]>(() => route.stops.map((s) => ({ distance: s.distance, kind: s.kind })), [route]);

  const name = useCallback((i: number) => route.stops[i].name[language], [route, language]);
  const log = useCallback((text: string, at: number) => setTimeline((l) => [{ id: nextId.current++, at, text }, ...l].slice(0, 6)), []);

  const onEvent = useCallback((e: SimEvent) => {
    const at = clockStart.current + e.t * 1000;
    if (e.type === "arrive") reachedAt.current[e.stop] = at;
    if (e.type === "arrive" && e.stop === YOUR_STOP) { setToast(t("demo.worker.atStop")); log(t("demo.ev.arrived"), at); }
    if (e.type === "depart" && e.stop === YOUR_STOP) { setPickedUp(true); setToast(null); log(t("demo.ev.pickedUp"), at); }
    if (e.type === "depart" && e.stop !== YOUR_STOP) log(t("demo.ev.departed").replace("{stop}", name(e.stop)), at);
    if (e.type === "lap") { lapStart.current = e.t; reachedAt.current = {}; countdown.current = null; setPickedUp(false); toasted.current = false; setToast(null); log(t("demo.ev.restart"), at); }
  }, [t, log, name]);

  const { sim, frame, snapshot, running } = useSimulatedVehicle({
    path: route.path, stops: simStops, cruiseKmh: CRUISE_KMH, startDistance, endDistance, loop: true, seed: 11,
    playing, multiplier, containerRef: container, onEvent,
  });

  // Countdown to the worker's stop: ticks down steadily and follows the measured ETA gently.
  const countdown = useRef<{ value: number; t: number } | null>(null);
  if (!countdown.current || countdown.current.t !== snapshot.t) countdown.current = steadyEta(countdown.current, sim.etaTo(yourStop.distance), snapshot.t);
  const eta = snapshot.distance >= yourStop.distance ? 0 : countdown.current?.value ?? null;

  // 500 m before the stop: "Your bus is N min away" (once per lap)
  useEffect(() => {
    const toYourStop = yourStop.distance - snapshot.distance;
    const e = sim.etaTo(yourStop.distance);
    if (toasted.current || toYourStop <= 0 || toYourStop > NEAR_METERS || e === null) return;
    toasted.current = true;
    const min = Math.round(e / 60);
    const text = min < 1 ? t("demo.worker.toastSoon") : t("demo.worker.toast").replace("{min}", String(min));
    setToast(text);
    log(min < 1 ? t("demo.worker.toastSoon") : t("demo.ev.near").replace("{min}", String(min)), clockStart.current + snapshot.t * 1000);
    const h = setTimeout(() => setToast((cur) => (cur === text ? null : cur)), 6000);
    return () => clearTimeout(h);
  }, [snapshot, sim, yourStop, t, log]);

  const stopStates: StopState[] = route.stops.map((s, i) => {
    if (i === YOUR_STOP && pickedUp) return "done";
    if (snapshot.dwellingAt === i) return "next";
    if (s.distance <= snapshot.distance + 0.5) return "passed";
    return i === snapshot.nextStop ? "next" : "later";
  });

  const fit = useMemo<LatLng[]>(() => [[route.stops[START_STOP].lat, route.stops[START_STOP].lng], [yourStop.lat, yourStop.lng], [route.stops[LAP_END_STOP].lat, route.stops[LAP_END_STOP].lng]], [route, yourStop]);
  const recenter = () => { setFollow(false); map?.fitBounds(fit, { padding: [50, 50], maxZoom: 16 }); };

  const clock = (offsetSeconds: number) => new Date(clockStart.current + (snapshot.t + offsetSeconds) * 1000)
    .toLocaleTimeString(language === "ar" ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit" });
  const nextIdx = snapshot.dwellingAt ?? snapshot.nextStop;
  const nextName = nextIdx < route.stops.length ? name(nextIdx) : "";
  const nextEta = nextIdx < route.stops.length ? sim.etaTo(route.stops[nextIdx].distance) : null;
  const progress = Math.round((snapshot.distance / route.path.total) * 100);

  const hud = (
    <div className="glass-card p-3 text-xs space-y-2 w-full sm:w-64" data-testid="demo-hud">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-sm"><Bus className="w-4 h-4 text-primary" /> {route.plate[language]}</span>
        <span className="text-muted-foreground">{t("demo.hud.driver")}: {t("demo.worker.driverName")}</span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1"><Gauge className="w-3.5 h-3.5 text-muted-foreground" /> <b className="tabular-nums">{Math.round(snapshot.speedKmh)}</b> {t("demo.hud.kmh")}</span>
        <span className="inline-flex items-center gap-1 text-muted-foreground"><SatelliteDish className="w-3.5 h-3.5" /> {t("demo.hud.fix").replace("{s}", String(Math.max(1, Math.ceil(snapshot.fixAge))))}</span>
      </div>
      <div className="rounded-lg bg-primary/10 border border-primary/30 p-2">
        {pickedUp ? (
          <p className="font-semibold text-success flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> {t("demo.worker.pickedUp")}</p>
        ) : (
          <>
            <p className="text-muted-foreground">{t("demo.worker.toYourStop")}</p>
            <p className="text-2xl font-display font-bold tabular-nums text-primary" data-testid="demo-eta">
              {snapshot.dwellingAt === YOUR_STOP ? "00:00" : eta === null ? "--:--" : formatMmSs(eta)}
            </p>
          </>
        )}
      </div>
      <p className="truncate">
        <span className="text-muted-foreground">{snapshot.dwellingAt !== null ? t("demo.hud.atStop") : t("demo.hud.next")}:</span> <b>{nextName}</b>
        {snapshot.dwellingAt === null && nextEta !== null && <span className="tabular-nums text-muted-foreground"> · {formatMmSs(nextEta)}</span>}
      </p>
      <div>
        <div className="flex justify-between text-muted-foreground mb-1"><span>{t("demo.hud.progress")}</span><span className="tabular-nums">{progress}%</span></div>
        <div className="h-1.5 rounded-full bg-secondary overflow-hidden"><div className="h-full bg-primary transition-[width] duration-300" style={{ width: `${progress}%` }} /></div>
      </div>
    </div>
  );

  return (
    <div ref={container} className="relative z-10 grid gap-4 lg:grid-cols-[1fr_15rem]" data-demo-ready>
      <div className="space-y-3">
        <DemoMap route={route} frame={frame} stopStates={stopStates} personStop={YOUR_STOP} personLabel={pickedUp ? t("demo.worker.pickedUp") : t("demo.worker.yourStop")}
          follow={follow} fit={fit} onMap={setMap} className="h-[340px] sm:h-[440px]">
          <DemoBadge />
          <div className="absolute top-3 end-3 z-[1000] hidden sm:block">{hud}</div>
          <AnimatePresence>
            {toast && (
              <motion.div key={toast} initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}
                className="absolute top-12 start-3 sm:start-1/2 sm:-translate-x-1/2 z-[1001] glass-card px-3 py-2 flex items-center gap-2 text-xs font-medium max-w-[80%]" role="status">
                <Bell className="w-4 h-4 text-primary shrink-0" /> {toast}
              </motion.div>
            )}
          </AnimatePresence>
          {!running && !playing && reduced && (
            <div className="absolute inset-x-3 bottom-14 z-[1000] glass-card p-2 text-xs">{t("demo.reducedMotion")}</div>
          )}
          <DemoControls playing={playing} onPlay={() => setPlaying((p) => !p)} multiplier={multiplier} onMultiplier={setMultiplier}
            follow={follow} onFollow={() => setFollow((f) => !f)} onRecenter={recenter} map={map} />
        </DemoMap>
        <div className="sm:hidden">{hud}</div>
      </div>

      <aside className="glass-card p-4 text-sm h-fit">
        <p className="text-xs uppercase tracking-[0.2em] text-primary mb-3">{t("demo.stops")}</p>
        <ol className="space-y-2.5">
          {route.stops.map((s, i) => {
            const state = stopStates[i];
            // stops before the start were passed earlier (estimated at cruise speed); later ones show their ETA
            const before = s.distance <= startDistance ? lapStart.current - snapshot.t - (startDistance - s.distance) / (CRUISE_KMH / 3.6) : null;
            const e = sim.etaTo(s.distance);
            const time = before !== null ? clock(before)
              : reachedAt.current[i] ? new Date(reachedAt.current[i]).toLocaleTimeString(language === "ar" ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit" })
              : state === "later" || state === "next" ? (s.distance <= endDistance && e !== null ? clock(e) : null) : null;
            return (
              <li key={i} className="flex items-start gap-2">
                <span className={`mt-1 shrink-0 w-2.5 h-2.5 eva-stop eva-stop-${state}`} />
                <div className="min-w-0 flex-1">
                  <p className={`truncate ${i === YOUR_STOP ? "font-semibold text-success" : state === "passed" ? "text-muted-foreground" : ""}`}>
                    {i === YOUR_STOP && <MapPin className="inline w-3.5 h-3.5 me-1" />}{s.name[language]}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {i === YOUR_STOP && pickedUp ? t("demo.worker.pickedUp") : t(`demo.stop.${state === "done" ? "passed" : state}`)}
                    {time && <span className="tabular-nums"> · {time}</span>}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
        {showTimeline && (
          <div className="mt-4 pt-3 border-t border-border/40">
            <p className="text-xs uppercase tracking-[0.2em] text-primary mb-2">{t("demo.timeline")}</p>
            {timeline.length === 0 ? <p className="text-xs text-muted-foreground">—</p> : (
              <ul className="space-y-1.5 text-xs">
                {timeline.map((e) => (
                  <li key={e.id} className="flex gap-2"><span className="tabular-nums text-muted-foreground">{new Date(e.at).toLocaleTimeString(language === "ar" ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span><span>{e.text}</span></li>
                ))}
              </ul>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};

export default ArrivalDemo;
