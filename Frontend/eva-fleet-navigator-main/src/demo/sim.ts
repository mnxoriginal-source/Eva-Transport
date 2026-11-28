/**
 * Vehicle simulation for the public demos: drives a vehicle along a real-street path with a speed profile
 * (cruise speed, slowing down before stops, random traffic dips), dwells at stops and loops.
 * Time is passed in by the caller (`step(dt)`), so it is deterministic and testable.
 */
import { LatLng, PreparedPath, etaSeconds, positionAt, seededRandom } from "./geo";

export interface SimStop {
  /** distance along the path, metres */
  distance: number;
  kind: "start" | "stop" | "checkpoint" | "end";
  /** seconds to wait here instead of the default 3–5 s (e.g. a worker who is late) */
  dwell?: number;
  /** drive through without stopping (truck checkpoints): "arrive" and "depart" are reported as it passes */
  pass?: boolean;
}

export interface SimOptions {
  path: PreparedPath;
  /** Stops where the vehicle dwells, in order (stops before startDistance are ignored). */
  stops: SimStop[];
  cruiseKmh: number;
  startDistance?: number;
  /** Where a lap ends (default: end of the path). */
  endDistance?: number;
  loop?: boolean;
  /** Dwell range at each stop, seconds (default 3–5). */
  dwell?: [number, number];
  /** Seconds to wait at the start of every lap before driving (e.g. loading a truck). */
  startDwell?: number;
  seed?: number;
}

export type SimEvent =
  | { type: "arrive"; stop: number; t: number }
  | { type: "depart"; stop: number; t: number }
  | { type: "lap"; t: number };

/** km/h per second */
const ACCEL = 7;
const BRAKE = 14;
const SLOW_RADIUS = 160; // metres before a stop where the vehicle slows down
const CRAWL_KMH = 8;
const SMOOTH_SECONDS = 20; // ETA uses the driving speed averaged over ~20 s

export class VehicleSim {
  readonly opts: Required<Omit<SimOptions, "seed">>;
  private rnd: () => number;
  /** distance travelled along the path (m) */
  distance: number;
  speedKmh = 0;
  smoothedKmh: number;
  /** seconds of simulated time since start */
  t = 0;
  dwellLeft = 0;
  /** index (into opts.stops) of the stop the vehicle is standing at, or null */
  dwellingAt: number | null = null;
  /** index of the next stop ahead (opts.stops.length when none) */
  nextStop: number;
  lap = 0;
  finished = false;
  private dipUntil = -1;
  private dipFactor = 1;
  private nextDipAt: number;
  private events: SimEvent[] = [];

  constructor(o: SimOptions) {
    const endDistance = Math.min(o.endDistance ?? o.path.total, o.path.total);
    this.opts = { startDistance: 0, endDistance, loop: true, dwell: [3, 5], startDwell: 0, ...o, stops: o.stops } as Required<Omit<SimOptions, "seed">>;
    this.opts.endDistance = endDistance;
    this.rnd = seededRandom(o.seed ?? 7);
    this.distance = this.opts.startDistance;
    this.smoothedKmh = o.cruiseKmh * 0.75; // a typical average with stops and traffic
    this.nextStop = this.firstStopAfter(this.distance);
    this.nextDipAt = 15 + this.rnd() * 20;
    this.dwellLeft = this.opts.startDwell;
  }

  /** Waiting at the start of a lap (startDwell), e.g. loading. */
  get atStart() {
    return this.dwellLeft > 0 && this.dwellingAt === null && Math.abs(this.distance - this.opts.startDistance) < 0.5;
  }

  private firstStopAfter(d: number) {
    const i = this.opts.stops.findIndex((s) => s.distance > d + 0.01 && s.distance <= this.opts.endDistance + 0.01);
    return i === -1 ? this.opts.stops.length : i;
  }

  /** Index of the next stop where the vehicle actually stops (skips drive-through stops). */
  private nextHaltIndex() {
    let i = this.nextStop;
    while (i < this.opts.stops.length && this.opts.stops[i].pass) i++;
    return i;
  }

  /** Distance where the current lap stops: the next real stop, or the lap end. */
  private nextHalt() {
    const s = this.opts.stops[this.nextHaltIndex()];
    return s && s.distance <= this.opts.endDistance ? s.distance : this.opts.endDistance;
  }

  /** Target speed now: cruise, reduced by traffic dips and when approaching the next halt. */
  targetKmh() {
    let target = this.opts.cruiseKmh * (this.t < this.dipUntil ? this.dipFactor : 1);
    const remaining = this.nextHalt() - this.distance;
    if (remaining < SLOW_RADIUS) target = Math.min(target, CRAWL_KMH + (this.opts.cruiseKmh - CRAWL_KMH) * (remaining / SLOW_RADIUS));
    return Math.max(CRAWL_KMH, target);
  }

  /** Advances the simulation by dt seconds (call with small steps, e.g. ≤ 0.25 s). */
  step(dt: number) {
    if (this.finished || dt <= 0) return;
    this.t += dt;

    if (this.dwellLeft > 0) {
      this.dwellLeft -= dt;
      this.speedKmh = 0;
      if (this.dwellLeft <= 0) this.leaveStop();
      return;
    }

    if (this.t >= this.nextDipAt) {
      this.dipUntil = this.t + 5 + this.rnd() * 6;
      this.dipFactor = 0.3 + this.rnd() * 0.3;
      this.nextDipAt = this.dipUntil + 20 + this.rnd() * 25;
    }

    const target = this.targetKmh();
    const delta = target - this.speedKmh;
    this.speedKmh += Math.max(-BRAKE * dt, Math.min(ACCEL * dt, delta));
    this.speedKmh = Math.max(0, this.speedKmh);
    this.smoothedKmh += (this.speedKmh - this.smoothedKmh) * Math.min(1, dt / SMOOTH_SECONDS);

    const halt = this.nextHalt();
    const move = (this.speedKmh / 3.6) * dt;
    const reached = this.distance + move >= halt - 0.01;
    this.distance = reached ? halt : this.distance + move;
    // drive-through stops passed on the way
    while (this.nextStop < this.opts.stops.length && this.opts.stops[this.nextStop].pass && this.opts.stops[this.nextStop].distance <= this.distance + 0.01) {
      this.events.push({ type: "arrive", stop: this.nextStop, t: this.t }, { type: "depart", stop: this.nextStop, t: this.t });
      this.nextStop++;
    }
    if (reached) { this.speedKmh = 0; this.arrive(); }
  }

  private arrive() {
    const isStop = this.nextStop < this.opts.stops.length && Math.abs(this.opts.stops[this.nextStop].distance - this.distance) < 0.5;
    if (isStop) this.events.push({ type: "arrive", stop: this.nextStop, t: this.t });
    const [lo, hi] = this.opts.dwell;
    this.dwellingAt = isStop ? this.nextStop : null;
    const own = isStop ? this.opts.stops[this.nextStop].dwell : undefined;
    this.dwellLeft = own ?? lo + this.rnd() * (hi - lo);
  }

  private leaveStop() {
    this.dwellLeft = 0;
    const atEnd = this.distance >= this.opts.endDistance - 0.5;
    if (this.dwellingAt !== null) this.events.push({ type: "depart", stop: this.dwellingAt, t: this.t });
    this.dwellingAt = null;
    if (atEnd) {
      if (!this.opts.loop) { this.finished = true; return; }
      this.lap++;
      this.distance = this.opts.startDistance;
      this.dwellLeft = this.opts.startDwell;
      this.events.push({ type: "lap", t: this.t });
    }
    this.nextStop = this.firstStopAfter(this.distance);
  }

  /** Events since the last call (arrivals, departures, laps). */
  drainEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  position(): { pos: LatLng; heading: number } {
    const { pos, heading } = positionAt(this.opts.path, this.distance);
    return { pos, heading };
  }

  /** Seconds until reaching `distance` along the path (null while too slow to estimate); 0 once passed. */
  etaTo(distance: number): number | null {
    const remaining = distance - this.distance;
    if (remaining <= 0) return 0;
    return etaSeconds(remaining, Math.max(this.smoothedKmh, this.speedKmh));
  }
}
