import { describe, it, expect } from "vitest";
import { angleDelta, bearing, etaSeconds, formatMmSs, haversine, offset, positionAt, preparePath, steadyEta, type LatLng } from "@/demo/geo";
import { VehicleSim, type SimEvent } from "@/demo/sim";
import { DEMO_ROUTES, loadRoute } from "@/demo/routes";

describe("geo", () => {
  it("haversine: 1° of latitude ≈ 111.2 km; Cairo → Alexandria ≈ 180 km", () => {
    expect(haversine([30, 31], [31, 31])).toBeGreaterThan(111_000);
    expect(haversine([30, 31], [31, 31])).toBeLessThan(111_400);
    const d = haversine([30.0444, 31.2357], [31.2001, 29.9187]);
    expect(d / 1000).toBeGreaterThan(175);
    expect(d / 1000).toBeLessThan(185);
    expect(haversine([30, 31], [30, 31])).toBe(0);
  });

  it("bearing: north 0°, east 90°, south 180°, west 270°", () => {
    expect(bearing([30, 31], [30.01, 31])).toBeCloseTo(0, 1);
    expect(bearing([30, 31], [30, 31.01])).toBeCloseTo(90, 0);
    expect(bearing([30.01, 31], [30, 31])).toBeCloseTo(180, 1);
    expect(bearing([30, 31.01], [30, 31])).toBeCloseTo(270, 0);
  });

  it("offset moves the given distance in the given direction", () => {
    const p: LatLng = [30.05, 31.33];
    const q = offset(p, 8, 45);
    expect(haversine(p, q)).toBeCloseTo(8, 3);
    expect(bearing(p, q)).toBeCloseTo(45, 0);
  });

  it("positionAt interpolates along the path and gives the segment's heading", () => {
    const path = preparePath([[30, 31], [30.01, 31], [30.01, 31.01]]); // north, then east
    expect(path.total).toBeCloseTo(haversine([30, 31], [30.01, 31]) + haversine([30.01, 31], [30.01, 31.01]), 6);
    const half = positionAt(path, path.cum[1] / 2);
    expect(half.pos[0]).toBeCloseTo(30.005, 6);
    expect(half.pos[1]).toBeCloseTo(31, 6);
    expect(half.heading).toBeCloseTo(0, 1);
    const later = positionAt(path, path.cum[1] + 100);
    expect(later.heading).toBeCloseTo(90, 0);
    expect(haversine(later.pos, [30.01, 31])).toBeCloseTo(100, 0);
    // clamped at both ends
    expect(positionAt(path, -50).pos).toEqual([30, 31]);
    expect(positionAt(path, path.total + 50).pos[1]).toBeCloseTo(31.01, 9);
  });

  it("etaSeconds = remaining distance ÷ speed; null when standing still", () => {
    expect(etaSeconds(1000, 36)).toBeCloseTo(100, 6); // 36 km/h = 10 m/s
    expect(etaSeconds(0, 36)).toBe(0);
    expect(etaSeconds(500, 0)).toBeNull();
    expect(formatMmSs(192)).toBe("03:12");
    expect(formatMmSs(0)).toBe("00:00");
    expect(angleDelta(350, 10)).toBe(20);
    expect(angleDelta(10, 350)).toBe(-20);
  });
});

describe("steadyEta", () => {
  it("counts down with time and drifts gently towards the measured ETA instead of jumping", () => {
    let c = steadyEta(null, 180, 0)!;
    expect(c.value).toBe(180);
    c = steadyEta(c, 200, 1)!; // measured ETA jumped up by 21 s (vehicle slowed)
    expect(c.value).toBeLessThan(181);
    expect(c.value).toBeGreaterThan(179);
    // over a minute of steady driving the countdown keeps going down
    let last = c.value;
    for (let t = 2; t <= 60; t++) { c = steadyEta(c, 200 - t, t)!; expect(c.value).toBeLessThanOrEqual(last + 1e-9); last = c.value; }
    expect(c.value).toBeCloseTo(140, -1);
    expect(steadyEta(c, 0, 61)!.value).toBe(0);
    expect(steadyEta(c, null, 70)!.value).toBeCloseTo(c.value - 10, 6);
  });
});

describe("demo routes", () => {
  it("each route follows real streets (≥ 80 points, no straight shortcut) and its stops lie on the polyline", () => {
    expect(DEMO_ROUTES.map((r) => r.id)).toEqual(["bus-nasr-heliopolis", "bus-maadi-smart-village", "truck-october-ring-road"]);
    for (const r of DEMO_ROUTES) {
      const route = loadRoute(r.id);
      expect(route.path.points.length).toBeGreaterThanOrEqual(80);
      // OSRM keeps few points on straight motorways, but never jumps more than 1 km …
      for (let i = 1; i < route.path.points.length; i++) expect(haversine(route.path.points[i - 1], route.path.points[i])).toBeLessThan(1000);
      // … and the road distance is clearly longer than the straight line between the ends.
      const ends = haversine(route.path.points[0], route.path.points[route.path.points.length - 1]);
      expect(route.path.total).toBeGreaterThan(ends * 1.1);
      expect(route.stops[0].kind).toBe("start");
      expect(route.stops[route.stops.length - 1].kind).toBe("end");
      let last = -1;
      for (const s of route.stops) {
        expect(route.path.points[s.index]).toEqual([s.lat, s.lng]);
        expect(s.distance).toBeGreaterThan(last);
        last = s.distance;
        expect(s.name.en).toBeTruthy();
        expect(s.name.ar).toBeTruthy();
      }
    }
  });
});

describe("VehicleSim", () => {
  const path = preparePath([[30, 31], [30.009, 31]]); // ≈ 1 km straight north
  const run = (sim: VehicleSim, seconds: number, dt = 0.1) => { for (let t = 0; t < seconds; t += dt) sim.step(dt); };

  it("accelerates to cruise speed, slows before a stop, dwells 3–5 s there and continues", () => {
    const stopAt = 600;
    const sim = new VehicleSim({ path, stops: [{ distance: stopAt, kind: "stop" }], cruiseKmh: 40, loop: false, seed: 1 });
    run(sim, 10);
    expect(sim.speedKmh).toBeGreaterThan(35);
    expect(sim.distance).toBeGreaterThan(50);
    // drive until the stop is reached
    let arrivedAt = -1, departedAt = -1, minSpeedNear = Infinity;
    for (let i = 0; i < 3000 && departedAt < 0; i++) {
      sim.step(0.1);
      if (stopAt - sim.distance < 40 && stopAt - sim.distance > 0) minSpeedNear = Math.min(minSpeedNear, sim.speedKmh);
      for (const e of sim.drainEvents()) {
        if (e.type === "arrive") { arrivedAt = e.t; expect(sim.distance).toBe(stopAt); }
        if (e.type === "depart") departedAt = e.t;
      }
    }
    expect(arrivedAt).toBeGreaterThan(0);
    expect(minSpeedNear).toBeLessThan(15); // slowed down near the stop
    expect(departedAt - arrivedAt).toBeGreaterThanOrEqual(3);
    expect(departedAt - arrivedAt).toBeLessThanOrEqual(5.2);
  });

  it("ETA to a point = remaining distance ÷ smoothed speed, and reaches 0 when passed", () => {
    const sim = new VehicleSim({ path, stops: [], cruiseKmh: 36, loop: false, seed: 2 });
    run(sim, 60);
    const eta = sim.etaTo(900)!;
    const expected = (900 - sim.distance) / (Math.max(sim.smoothedKmh, sim.speedKmh) / 3.6);
    expect(eta).toBeCloseTo(expected, 6);
    run(sim, 200);
    expect(sim.etaTo(900)).toBe(0);
  });

  it("loops back to the start after the end and reports the lap; heading follows the path", () => {
    const sim = new VehicleSim({ path, stops: [{ distance: path.total, kind: "end" }], cruiseKmh: 60, loop: true, seed: 3 });
    expect(sim.position().heading).toBeCloseTo(0, 1);
    const events: string[] = [];
    for (let i = 0; i < 3000 && !events.includes("lap"); i++) { sim.step(0.1); events.push(...sim.drainEvents().map((e) => e.type)); }
    expect(events).toEqual(["arrive", "depart", "lap"]);
    expect(sim.distance).toBe(0);
    expect(sim.lap).toBe(1);
  });

  it("is deterministic for the same seed", () => {
    const a = new VehicleSim({ path, stops: [], cruiseKmh: 40, seed: 9 });
    const b = new VehicleSim({ path, stops: [], cruiseKmh: 40, seed: 9 });
    run(a, 40); run(b, 40);
    expect(a.distance).toBe(b.distance);
  });
});

describe("worker preview scenario (same settings as ArrivalDemo)", () => {
  it("the countdown never goes up and reaches ~0 when the bus really arrives at the worker's stop", () => {
    const route = loadRoute("bus-nasr-heliopolis");
    const stops = route.stops.map((s) => ({ distance: s.distance, kind: s.kind }));
    const sim = new VehicleSim({ path: route.path, stops, cruiseKmh: 38, startDistance: route.stops[2].distance, endDistance: route.stops[4].distance, loop: true, seed: 11 });
    const yours = route.stops[3].distance;
    let c: { value: number; t: number } | null = null;
    let first = -1, arrivedAt = -1, shownAtArrival = -1, shownAt500 = -1, t500 = -1, prev = Infinity;
    for (let i = 0; i < 4 * 600 && arrivedAt < 0; i++) {
      sim.step(0.25);
      c = steadyEta(c, sim.etaTo(yours), sim.t);
      if (first < 0) first = c!.value;
      expect(c!.value).toBeLessThanOrEqual(prev + 1e-9);
      prev = c!.value;
      if (t500 < 0 && yours - sim.distance <= 500) { t500 = sim.t; shownAt500 = c!.value; }
      for (const e of sim.drainEvents()) if (e.type === "arrive" && e.stop === 3) { arrivedAt = e.t; shownAtArrival = c!.value; }
    }
    expect(arrivedAt).toBeGreaterThan(60);           // a real drive of 1.3 km, not a jump
    expect(arrivedAt).toBeLessThan(400);
    expect(shownAtArrival).toBeLessThan(20);          // the countdown is close to zero on arrival
    expect(Math.abs(shownAt500 - (arrivedAt - t500))).toBeLessThan(30); // "N min away" at 500 m is about right
    expect(Math.abs(first - arrivedAt)).toBeLessThan(arrivedAt * 0.35); // first estimate within 35 %
    console.log(`worker scenario: arrival after ${arrivedAt.toFixed(0)} s, first countdown ${first.toFixed(0)} s, at 500 m showed ${shownAt500.toFixed(0)} s (real ${(arrivedAt - t500).toFixed(0)} s), on arrival ${shownAtArrival.toFixed(0)} s`);
  });
});

describe("VehicleSim stop options", () => {
  const path = preparePath([[30, 31], [30.009, 31]]);
  it("waits the stop's own dwell time, and drives through 'pass' stops without stopping", () => {
    const sim = new VehicleSim({ path, cruiseKmh: 40, loop: false, seed: 4, stops: [
      { distance: 300, kind: "checkpoint", pass: true },
      { distance: 700, kind: "stop", dwell: 12 },
    ] });
    const ev: { type: string; stop?: number; t: number; speed: number }[] = [];
    for (let i = 0; i < 4000 && !ev.some((e) => e.type === "depart" && e.stop === 1); i++) {
      sim.step(0.1);
      for (const e of sim.drainEvents()) ev.push({ ...e, speed: sim.speedKmh });
    }
    const passArrive = ev.find((e) => e.type === "arrive" && e.stop === 0)!;
    expect(passArrive.speed).toBeGreaterThan(30); // did not slow down for the checkpoint
    expect(ev.find((e) => e.type === "depart" && e.stop === 0)!.t).toBe(passArrive.t);
    const a = ev.find((e) => e.type === "arrive" && e.stop === 1)!;
    const d = ev.find((e) => e.type === "depart" && e.stop === 1)!;
    expect(d.t - a.t).toBeGreaterThanOrEqual(12);
    expect(d.t - a.t).toBeLessThan(12.2);
  });
});

describe("driver preview scenarios (same settings as the demos)", () => {
  const collect = (sim: VehicleSim, until: (types: string[]) => boolean) => {
    const ev: (SimEvent & { speed: number; distance: number })[] = [];
    for (let i = 0; i < 4 * 7200 && !until(ev.map((e) => e.type)); i++) {
      sim.step(0.25);
      for (const e of sim.drainEvents()) ev.push({ ...e, speed: sim.speedKmh, distance: sim.distance });
    }
    return ev;
  };

  it("bus pickup run: stops at every pickup in order, waits longer for the late worker, then starts over", () => {
    const route = loadRoute("bus-nasr-heliopolis");
    const stops = route.stops.map((s, i) => ({ distance: s.distance, kind: s.kind, ...(i === 3 ? { dwell: 14 } : i === 2 ? { dwell: 7 } : {}) }));
    const sim = new VehicleSim({ path: route.path, stops, cruiseKmh: 40, loop: true, seed: 21 });
    const ev = collect(sim, (types) => types.includes("lap"));
    expect(ev.filter((e) => e.type === "arrive").map((e) => (e as { stop: number }).stop)).toEqual([1, 2, 3, 4, 5]);
    const wait = (stop: number) => ev.find((e) => e.type === "depart" && e.stop === stop)!.t - ev.find((e) => e.type === "arrive" && e.stop === stop)!.t;
    expect(wait(3)).toBeGreaterThanOrEqual(14);
    expect(wait(2)).toBeGreaterThanOrEqual(7);
    expect(wait(1)).toBeLessThan(5.5);
    expect(ev[ev.length - 1].type).toBe("lap");
  });

  it("truck delivery run: loads first, passes checkpoints without stopping, unloads at the warehouse", () => {
    const route = loadRoute("truck-october-ring-road");
    const stops = route.stops.map((s, i) => ({ distance: s.distance, kind: s.kind, ...(i > 0 && i < 4 ? { pass: true } : i === 4 ? { dwell: 10 } : {}) }));
    const sim = new VehicleSim({ path: route.path, stops, cruiseKmh: 65, loop: true, startDwell: 8, seed: 31 });
    expect(sim.atStart).toBe(true);
    sim.step(5);
    expect(sim.distance).toBe(0); // still loading
    const ev = collect(sim, (types) => types.includes("lap"));
    const arrivals = ev.filter((e) => e.type === "arrive");
    expect(arrivals.map((e) => (e as { stop: number }).stop)).toEqual([1, 2, 3, 4]);
    for (const cp of arrivals.slice(0, 3)) expect(cp.speed).toBeGreaterThan(20); // drove through
    const end = ev.findIndex((e) => e.type === "arrive" && e.stop === 4);
    expect(ev[end + 1].t - ev[end].t).toBeGreaterThanOrEqual(10);
    expect(sim.atStart).toBe(true); // loading again after the lap
  });
});
