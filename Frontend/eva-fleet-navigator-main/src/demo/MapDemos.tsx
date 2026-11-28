/**
 * Role map demos built on DriveDemo: the bus driver's pickup run, the truck driver's delivery run, planned vs actual
 * route, follow mode and a simple tracking view. All data is simulated (Demo badge); routes are real streets.
 */
import { useCallback, useMemo, useRef } from "react";
import L from "leaflet";
import { Marker } from "react-leaflet";
import { CheckCircle2, Clock, MessageSquare, Package, UserX } from "lucide-react";
import { TranslationKey, useLanguage } from "@/contexts/LanguageContext";
import DriveDemo, { DriveContext } from "./DriveDemo";
import { offset, positionAt } from "./geo";
import type { SimEvent } from "./sim";

// ───────────────────────── Bus driver: pickup run ─────────────────────────

/** Nasr City route: 0 Youssef Abbas (depot) · 1 Abbas El Akkad · 2 Rabaa · 3 Ahmed Tayseer · 4 El Merghany · 5 Roxy (drop-off). */
const WORKERS = [
  { stop: 1 }, { stop: 1 },
  { stop: 2 }, { stop: 2, absent: true },
  { stop: 3 }, { stop: 3, late: true },
  { stop: 4 }, { stop: 4 },
] as const;
const LATE_STOP = 3;
const ABSENT_STOP = 2;

type PickupStatus = "waiting" | "picked" | "absent";

const workerPin = (name: string, late: boolean) => new L.DivIcon({
  html: `<div style="display:flex;flex-direction:column;align-items:center;animation:eva-pop .35s ease-out">
    <div style="background:${late ? "#f59e0b" : "#22c55e"};width:20px;height:20px;border-radius:50%;border:2px solid #040707;display:flex;align-items:center;justify-content:center">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3"><circle cx="12" cy="8" r="4"/><path d="M6 21v-2a4 4 0 014-4h4a4 4 0 014 4v2"/></svg></div>
    <div style="margin-top:2px;background:rgba(4,7,7,.85);color:#fff;font-size:10px;font-weight:600;padding:0 5px;border-radius:4px;white-space:nowrap">${name}</div></div>`,
  className: "",
  iconSize: [60, 40],
  iconAnchor: [30, 10],
});

const usePickupRun = () => {
  const { t } = useLanguage();
  const names = t("demo.worker.names").split(",");
  /** status of each worker: picked up / absent once the bus has left their stop in this lap */
  const statusOf = (c: DriveContext, w: (typeof WORKERS)[number]): PickupStatus => {
    const left = c.reachedAt[w.stop] !== undefined && c.snapshot.dwellingAt !== w.stop;
    if (!left) return "waiting";
    return "absent" in w && w.absent ? "absent" : "picked";
  };
  /** messages the workers have sent so far in this lap (derived from the simulation) */
  const messagesOf = (c: DriveContext) => {
    const out: { who: string; key: TranslationKey; at: number }[] = [];
    if (c.snapshot.t - c.lapStart > 3) out.push({ who: names[3], key: "qm.absent", at: c.lapStart + 3 });
    const late = c.route.stops[LATE_STOP].distance;
    if (c.snapshot.distance >= late - 900 || c.reachedAt[LATE_STOP] !== undefined) out.push({ who: names[5], key: "qm.late", at: c.snapshot.t });
    return out;
  };
  return { names, statusOf, messagesOf };
};

/** Pins for workers still waiting within 2.5 km ahead of the bus (they "pop in" as the bus approaches). */
const WorkerPins = ({ c, names, statusOf }: { c: DriveContext; names: string[]; statusOf: (c: DriveContext, w: (typeof WORKERS)[number]) => PickupStatus }) => {
  const pins = useMemo(() => WORKERS.map((w, i) => {
    const stop = c.route.stops[w.stop];
    const sameStop = WORKERS.filter((x, j) => x.stop === w.stop && j < i).length;
    const { heading } = positionAt(c.route.path, stop.distance);
    const side = offset([stop.lat, stop.lng], 22, heading + 90);
    return offset(side, sameStop * 26 - 10, heading);
  }), [c.route]);
  return (
    <>
      {WORKERS.map((w, i) => {
        const ahead = c.route.stops[w.stop].distance - c.snapshot.distance;
        if (statusOf(c, w) !== "waiting" || ahead > 2500 || ("absent" in w && w.absent && c.snapshot.t - c.lapStart > 3)) return null;
        return <Marker key={`${c.snapshot.lap}-${i}`} position={pins[i]} icon={workerPin(names[i], "late" in w && !!w.late)} interactive={false} />;
      })}
    </>
  );
};

const statusChip: Record<PickupStatus, { cls: string; key: TranslationKey; Icon: typeof Clock }> = {
  waiting: { cls: "bg-secondary text-muted-foreground", key: "demo.bus.waiting", Icon: Clock },
  picked: { cls: "bg-success/15 text-success", key: "demo.bus.pickedUp", Icon: CheckCircle2 },
  absent: { cls: "bg-destructive/15 text-destructive", key: "demo.bus.absent", Icon: UserX },
};

export const PickupRunDemo = ({ showSchedule = false }: { showSchedule?: boolean }) => {
  const { t } = useLanguage();
  const { names, statusOf, messagesOf } = usePickupRun();
  const shownMessages = useRef(0);
  const lastLap = useRef(0);
  const stopOptions = useCallback((i: number) => (i === LATE_STOP ? { dwell: 14 } : i === ABSENT_STOP ? { dwell: 7 } : {}), []);

  const counts = (c: DriveContext) => {
    const s = WORKERS.map((w) => statusOf(c, w));
    return { picked: s.filter((x) => x === "picked").length, absent: s.filter((x) => x === "absent").length };
  };

  return (
    <DriveDemo routeId="bus-nasr-heliopolis" cruiseKmh={40} driverKey="demo.bus.driverName" startStop={0} endStop={5} seed={21}
      stopOptions={stopOptions} defaultFollow followZoom={16} speeds={[1, 4, 16]} defaultSpeed={4}
      layers={(c) => <WorkerPins c={c} names={names} statusOf={statusOf} />}
      hudExtra={(c) => {
        const { picked, absent } = counts(c);
        return (
          <p className="font-semibold" data-testid="pickup-count">
            {t("demo.bus.pickedCount").replace("{n}", String(picked)).replace("{total}", String(WORKERS.length))}
            {absent > 0 && <span className="text-destructive font-normal"> · {t("demo.bus.absentCount").replace("{n}", String(absent))}</span>}
          </p>
        );
      }}
      side={(c) => {
        const msgs = messagesOf(c);
        if (lastLap.current !== c.snapshot.lap) { lastLap.current = c.snapshot.lap; shownMessages.current = 0; }
        if (msgs.length > shownMessages.current) {
          const m = msgs[msgs.length - 1];
          shownMessages.current = msgs.length;
          queueMicrotask(() => c.toast(`${m.who}: ${t(m.key)}`));
        }
        const stopsWithWorkers = [...new Set(WORKERS.map((w) => w.stop))];
        return (
          <>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-primary mb-2">{t("demo.bus.checklist")}</p>
              <ol className="space-y-3">
                {stopsWithWorkers.map((si) => (
                  <li key={si}>
                    <p className={`text-xs mb-1 ${c.stopStates[si] === "passed" ? "text-muted-foreground" : "font-semibold"}`}>{c.route.stops[si].name[c.language]}</p>
                    <ul className="space-y-1">
                      {WORKERS.map((w, i) => w.stop !== si ? null : (() => {
                        const st = statusOf(c, w);
                        const chip = statusChip[st];
                        return (
                          <li key={i} className="flex items-center justify-between gap-2 text-xs">
                            <span>{names[i]}</span>
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${chip.cls}`}><chip.Icon className="w-3 h-3" /> {t(chip.key)}</span>
                          </li>
                        );
                      })())}
                    </ul>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-primary mb-2">{t("demo.bus.messages")}</p>
              {msgs.length === 0 ? <p className="text-xs text-muted-foreground">—</p> : (
                <ul className="space-y-2">
                  {msgs.map((m, i) => (
                    <li key={i} className="rounded-xl rounded-ss-sm bg-secondary px-3 py-2 text-xs" data-testid="demo-chat">
                      <p className="font-semibold flex items-center gap-1"><MessageSquare className="w-3 h-3 text-primary" /> {m.who}</p>
                      <p>{t(m.key)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {showSchedule && (
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-primary mb-2">{t("demo.bus.schedule")}</p>
                <ul className="space-y-1.5 text-xs">
                  {([["demo.bus.shiftMorning", 0, 8], ["demo.bus.shiftAfternoon", 8.5 * 3600, 6], ["demo.bus.shiftNight", 16 * 3600, 4]] as const).map(([key, off, n], i) => (
                    <li key={key} className={`flex justify-between gap-2 rounded-lg px-2 py-1.5 ${i === 0 ? "bg-primary/10 border border-primary/30" : "bg-secondary/60"}`}>
                      <span>{t(key)} · {t("demo.bus.workersCount").replace("{n}", String(n))}</span>
                      <span className="tabular-nums">{i === 0 ? t("demo.bus.now") : c.clockAt(c.lapStart + off)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        );
      }}
    />
  );
};

// ───────────────────────── Truck driver: delivery run ─────────────────────────

/** Truck route: 0 industrial zone · 1–3 checkpoints · 4 warehouse. */
const END = 4;
type DeliveryStatus = "loading" | "inTransit" | "delivered";
const deliveryStatus = (c: DriveContext): DeliveryStatus =>
  c.snapshot.atStart ? "loading" : c.snapshot.dwellingAt === END || c.reachedAt[END] !== undefined ? "delivered" : "inTransit";
const statusColor: Record<DeliveryStatus, string> = { loading: "bg-warning/15 text-warning", inTransit: "bg-primary/15 text-primary", delivered: "bg-success/15 text-success" };

export const DeliveryRunDemo = ({ variant = "run" }: { variant?: "run" | "checkpoints" | "cargo" }) => {
  const { t } = useLanguage();
  const stopOptions = useCallback((i: number) => (i > 0 && i < END ? { pass: true } : i === END ? { dwell: 10 } : {}), []);
  const onEvent = useCallback((e: SimEvent, c: DriveContext) => {
    if (e.type !== "arrive") return;
    const name = c.route.stops[e.stop].name[c.language];
    c.toast(e.stop === END ? t("demo.truck.deliveredToast").replace("{stop}", name) : t("demo.truck.toast").replace("{stop}", name));
  }, [t]);

  return (
    <DriveDemo routeId="truck-october-ring-road" cruiseKmh={65} driverKey="demo.truck.driverName" seed={31}
      stopOptions={stopOptions} startDwell={8} speeds={[1, 4, 16]} defaultSpeed={16} onEvent={onEvent}
      stopState={(i, base, c) => (i > 0 && i < END && c.reachedAt[i] !== undefined ? "done" : i === END && c.reachedAt[END] !== undefined ? "done" : base)}
      side={(c) => {
        const status = deliveryStatus(c);
        const cargo = (
          <div className={`rounded-xl border p-3 space-y-1.5 text-xs ${variant === "cargo" ? "border-primary/50 bg-primary/5" : "border-border/50"}`} data-testid="cargo-card">
            <p className="flex items-center gap-1.5 font-semibold text-sm"><Package className="w-4 h-4 text-primary" /> {t("demo.truck.cargo")}</p>
            <p><span className="text-muted-foreground">{t("demo.truck.reference")}:</span> DEL-0142</p>
            <p><span className="text-muted-foreground">{t("demo.truck.items")}:</span> {t("demo.truck.itemsValue")}</p>
            <p><span className="text-muted-foreground">{t("demo.truck.weight")}:</span> {t("demo.truck.weightValue")}</p>
            <p className="flex items-center gap-2"><span className="text-muted-foreground">{t("demo.truck.status")}:</span>
              <span className={`rounded-full px-2 py-0.5 font-semibold ${statusColor[status]}`} data-testid="cargo-status">{t(`demo.truck.${status}` as TranslationKey)}</span></p>
          </div>
        );
        const checkpoints = (
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-primary mb-2">{t("demo.truck.checkpoints")}</p>
            <ol className="space-y-2">
              {c.route.stops.map((s, i) => {
                const reached = c.reachedAt[i];
                const eta = c.sim.etaTo(s.distance);
                const st = c.stopStates[i];
                return (
                  <li key={i} className="flex items-start gap-2">
                    <span className={`mt-1 shrink-0 w-2.5 h-2.5 eva-stop eva-stop-${st}`} />
                    <div className="min-w-0">
                      <p className={`text-xs truncate ${st === "done" ? "text-success font-semibold" : ""}`}>{s.name[c.language]}</p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {i === 0 ? c.clockAt(c.lapStart)
                          : reached !== undefined ? `${t("demo.truck.reached")} · ${c.clockAt(reached)}`
                          : eta !== null ? `${t("demo.truck.expected")} · ${c.clock(eta)}` : ""}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        );
        const buttons = (
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-primary mb-2">{t("demo.truck.buttons")}</p>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {([["trips.start", status !== "loading"], ["bus.delayed", false], ["trips.complete", status === "delivered"]] as const).map(([key, done]) => (
                <span key={key} className={`rounded-lg px-2.5 py-1 border ${done ? "bg-primary text-primary-foreground border-primary" : "border-border/60 text-muted-foreground"}`}>{t(key)}</span>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">{t("field.status")}: <b>{t(`tripStatus.${status === "loading" ? "Scheduled" : status === "delivered" ? "Completed" : "InProgress"}` as TranslationKey)}</b></p>
          </div>
        );
        return variant === "checkpoints" ? <>{buttons}{checkpoints}{cargo}</> : variant === "cargo" ? <>{cargo}{checkpoints}</> : <>{cargo}{checkpoints}</>;
      }}
    />
  );
};

// ───────────────────────── Planned vs actual, follow mode, tracking ─────────────────────────

export const PlannedVsActualDemo = () => {
  const { t } = useLanguage();
  return (
    <DriveDemo routeId="bus-maadi-smart-village" cruiseKmh={60} driverKey="demo.worker.driverName" seed={41} speeds={[1, 4, 16]} defaultSpeed={16}
      side={(c) => {
        const driven = (c.snapshot.distance - c.route.stops[0].distance) / 1000;
        const hours = (c.snapshot.t - c.lapStart) / 3600;
        return (
          <>
            <ul className="space-y-2 text-xs">
              <li className="flex items-center gap-2"><span className="w-6 border-t-2 border-dashed border-primary/70" /> {t("demo.plan.legendPlanned")}</li>
              <li className="flex items-center gap-2"><span className="w-6 h-1 rounded bg-primary" /> {t("demo.plan.legendActual")}</li>
            </ul>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between"><dt className="text-muted-foreground">{t("demo.plan.planned")}</dt><dd className="tabular-nums">{(c.route.path.total / 1000).toFixed(1)} {t("demo.km")}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">{t("demo.plan.driven")}</dt><dd className="tabular-nums">{driven.toFixed(1)} {t("demo.km")}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">{t("demo.plan.avg")}</dt><dd className="tabular-nums">{hours > 0.002 ? Math.round(driven / hours) : "—"} {t("demo.hud.kmh")}</dd></div>
            </dl>
            <p className="text-[11px] text-muted-foreground">{t("demo.plan.note")}</p>
          </>
        );
      }}
    />
  );
};

export const FollowModeDemo = ({ vehicle = "bus" }: { vehicle?: "bus" | "truck" }) => {
  const { t } = useLanguage();
  const truckStops = useCallback((i: number) => (i > 0 && i < END ? { pass: true } : {}), []);
  return vehicle === "bus" ? (
    <DriveDemo routeId="bus-nasr-heliopolis" cruiseKmh={38} driverKey="demo.bus.driverName" seed={51} defaultFollow followZoom={17}
      side={() => <p className="text-xs text-muted-foreground">{t("demo.follow.note")}</p>} />
  ) : (
    <DriveDemo routeId="truck-october-ring-road" cruiseKmh={65} driverKey="demo.truck.driverName" seed={52} defaultFollow followZoom={16}
      stopOptions={truckStops} speeds={[1, 4, 16]} defaultSpeed={4}
      side={() => <p className="text-xs text-muted-foreground">{t("demo.follow.note")}</p>} />
  );
};

export const TrackingDemo = () => (
  <DriveDemo routeId="bus-nasr-heliopolis" cruiseKmh={40} driverKey="demo.worker.driverName" seed={61} speeds={[1, 4, 16]} defaultSpeed={4} />
);

