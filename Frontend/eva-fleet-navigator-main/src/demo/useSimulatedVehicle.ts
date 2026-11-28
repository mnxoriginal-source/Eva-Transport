import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import { LatLng, angleDelta, offset } from "./geo";
import { SimEvent, SimOptions, VehicleSim } from "./sim";

/** A simulated GPS fix: the true position plus a little noise, like a phone's GPS. */
export interface GpsFix { pos: LatLng; accuracy: number; at: number }

/** Mutable per-frame state for the map layer (read in its own animation loop; not React state). */
export interface SimFrame {
  /** smoothly animated marker position (between the last two fixes) */
  display: LatLng;
  heading: number;
  accuracy: number;
  /** fixes since the current lap started (the actual trail) */
  trail: LatLng[];
  /** bumped when the trail restarts (new lap) */
  trailVersion: number;
}

export interface SimSnapshot {
  distance: number;
  speedKmh: number;
  dwellingAt: number | null;
  nextStop: number;
  lap: number;
  /** waiting at the start of the lap (startDwell) */
  atStart: boolean;
  /** seconds since the last GPS fix */
  fixAge: number;
  t: number;
}

interface Params extends SimOptions {
  playing: boolean;
  /** 1 = real time, 4 = four times faster */
  multiplier: number;
  /** pause while this element is off-screen */
  containerRef: RefObject<HTMLElement>;
  onEvent?: (e: SimEvent, sim: VehicleSim) => void;
}

const FIX_MS = 1000;

/** prefers-reduced-motion: the demos start paused (static positions + a Play button). */
export const prefersReducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useSimulatedVehicle(p: Params) {
  const { path, stops, cruiseKmh, startDistance, endDistance, loop, dwell, startDwell, seed } = p;
  // A new simulation only when the route or its settings change (pass a memoised `stops` array).
  const sim = useMemo(() => new VehicleSim({ path, stops, cruiseKmh, startDistance, endDistance, loop, dwell, startDwell, seed }),
    [path, stops, cruiseKmh, startDistance, endDistance, loop, dwell, startDwell, seed]);
  const rnd = useRef(Math.random);

  const first = sim.position();
  const frame = useRef<SimFrame>({ display: first.pos, heading: first.heading, accuracy: 6, trail: [first.pos], trailVersion: 0 });
  const fixes = useRef<{ prev: GpsFix; last: GpsFix }>({ prev: { pos: first.pos, accuracy: 6, at: 0 }, last: { pos: first.pos, accuracy: 6, at: 0 } });
  const [snapshot, setSnapshot] = useState<SimSnapshot>(() => snap(sim, 0));
  const [visible, setVisible] = useState(true);
  const [pageVisible, setPageVisible] = useState(() => typeof document === "undefined" || document.visibilityState !== "hidden");

  // Reset the per-frame state when a new simulation starts.
  useEffect(() => {
    const s = sim.position();
    frame.current = { display: s.pos, heading: s.heading, accuracy: 6, trail: [s.pos], trailVersion: frame.current.trailVersion + 1 };
    const now = performance.now();
    fixes.current = { prev: { pos: s.pos, accuracy: 6, at: now }, last: { pos: s.pos, accuracy: 6, at: now } };
    setSnapshot(snap(sim, 0));
  }, [sim]);

  // Pause when off-screen or when the tab is hidden.
  useEffect(() => {
    const el = p.containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [p.containerRef]);
  useEffect(() => {
    const h = () => setPageVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", h);
    return () => document.removeEventListener("visibilitychange", h);
  }, []);

  const running = p.playing && visible && pageVisible;
  const onEvent = useRef(p.onEvent);
  onEvent.current = p.onEvent;
  const multiplier = useRef(p.multiplier);
  multiplier.current = p.multiplier;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastSnap = 0;
    // keep the "fix age" honest after a pause: the next fix comes one interval after resuming
    fixes.current.last.at = Math.max(fixes.current.last.at, last - FIX_MS + 50);
    const tick = (now: number) => {
      const wall = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (running) {
        let dt = wall * multiplier.current;
        while (dt > 0) { const s = Math.min(0.1, dt); sim.step(s); dt -= s; }
        for (const e of sim.drainEvents()) {
          if (e.type === "lap") {
            const s = sim.position();
            frame.current.trail = [s.pos];
            frame.current.trailVersion++;
            fixes.current = { prev: { pos: s.pos, accuracy: 6, at: now }, last: { pos: s.pos, accuracy: 6, at: now } };
          }
          onEvent.current?.(e, sim);
        }
        // a new GPS fix every second: true position + 3–8 m of noise, accuracy circle 5–12 m
        // at high playback speeds fixes come more often (up to 4 per second) so the trail still follows the road
        const fixEvery = FIX_MS / Math.min(4, Math.max(1, multiplier.current));
        if (now - fixes.current.last.at >= fixEvery) {
          const truth = sim.position().pos;
          const fix: GpsFix = { pos: offset(truth, 3 + rnd.current() * 5, rnd.current() * 360), accuracy: 5 + rnd.current() * 7, at: now };
          fixes.current = { prev: { ...fixes.current.last, pos: frame.current.display }, last: fix };
          frame.current.trail.push(fix.pos);
          frame.current.accuracy = fix.accuracy;
        }
        // the marker glides from where it is shown now to the latest fix over one fix interval (no jumps)
        const { prev, last: lf } = fixes.current;
        const k = Math.min(1, (now - lf.at) / (FIX_MS / Math.min(4, Math.max(1, multiplier.current))));
        frame.current.display = [prev.pos[0] + (lf.pos[0] - prev.pos[0]) * k, prev.pos[1] + (lf.pos[1] - prev.pos[1]) * k];
        const target = sim.position().heading;
        if (sim.speedKmh > 0.5) frame.current.heading = (frame.current.heading + angleDelta(frame.current.heading, target) * Math.min(1, wall * 4) + 360) % 360;
      }
      if (now - lastSnap > 250) { lastSnap = now; setSnapshot(snap(sim, (now - fixes.current.last.at) / 1000)); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sim, running]);

  return { sim, frame, snapshot, running };
}

function snap(sim: VehicleSim, fixAge: number): SimSnapshot {
  return { distance: sim.distance, speedKmh: sim.speedKmh, dwellingAt: sim.dwellingAt, nextStop: sim.nextStop, lap: sim.lap, atStart: sim.atStart, fixAge: Math.max(0, fixAge), t: sim.t };
}
