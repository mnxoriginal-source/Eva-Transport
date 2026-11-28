/** Pure geometry for the demo simulation (unit tested; no React, no Leaflet). */

export type LatLng = [number, number];

const R = 6371000; // mean Earth radius, metres
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Great-circle distance in metres. */
export const haversine = (a: LatLng, b: LatLng): number => {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** Initial bearing from a to b, degrees clockwise from north in [0, 360). */
export const bearing = (a: LatLng, b: LatLng): number => {
  const φ1 = rad(a[0]), φ2 = rad(b[0]), Δλ = rad(b[1] - a[1]);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (deg(Math.atan2(y, x)) + 360) % 360;
};

/** Moves `meters` from `p` towards `bearingDeg` (used for GPS jitter). */
export const offset = (p: LatLng, meters: number, bearingDeg: number): LatLng => {
  const δ = meters / R, θ = rad(bearingDeg), φ1 = rad(p[0]), λ1 = rad(p[1]);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return [deg(φ2), deg(λ2)];
};

export interface PreparedPath {
  points: LatLng[];
  /** cumulative distance (m) at each point; cum[0] = 0 */
  cum: number[];
  total: number;
}

export const preparePath = (points: LatLng[]): PreparedPath => {
  if (points.length < 2) throw new Error("A path needs at least 2 points.");
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + haversine(points[i - 1], points[i]));
  return { points, cum, total: cum[cum.length - 1] };
};

/** Index i of the segment [i, i+1] that contains distance d (binary search). */
const segmentAt = (p: PreparedPath, d: number) => {
  let lo = 0, hi = p.cum.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (p.cum[mid] <= d) lo = mid; else hi = mid - 1;
  }
  return lo;
};

/**
 * Position and heading after travelling `d` metres along the path (clamped to [0, total]).
 * Heading is the bearing of the segment the point lies on (zero-length segments are skipped).
 */
export const positionAt = (p: PreparedPath, d: number): { pos: LatLng; heading: number; segment: number } => {
  const dist = Math.max(0, Math.min(p.total, d));
  let i = segmentAt(p, dist);
  const segLen = p.cum[i + 1] - p.cum[i];
  const t = segLen > 0 ? (dist - p.cum[i]) / segLen : 0;
  const a = p.points[i], b = p.points[i + 1];
  const pos: LatLng = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // heading: first non-degenerate segment from i onwards (or backwards at the very end)
  while (i < p.points.length - 2 && p.cum[i + 1] - p.cum[i] < 0.5) i++;
  let j = i;
  while (j > 0 && p.cum[j + 1] - p.cum[j] < 0.5) j--;
  return { pos, heading: bearing(p.points[j], p.points[j + 1]), segment: i };
};

/** Seconds to cover `remainingMeters` at `speedKmh`; null when the vehicle (almost) stands still. */
export const etaSeconds = (remainingMeters: number, speedKmh: number): number | null => {
  if (remainingMeters <= 0) return 0;
  if (speedKmh < 1) return null;
  return remainingMeters / (speedKmh / 3.6);
};

/** "03:12" (minutes may exceed 59: "75:00"). */
export const formatMmSs = (seconds: number): string => {
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** Shortest signed angle from a to b in degrees, in (-180, 180]. */
export const angleDelta = (a: number, b: number) => {
  const d = (((b - a) % 360) + 540) % 360 - 180;
  return d === -180 ? 180 : d;
};

/** Deterministic pseudo-random numbers (mulberry32) so the demo and its tests are repeatable. */
export const seededRandom = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/**
 * A countdown that behaves like one: it goes down with elapsed time and is pulled gently (`pull` per update)
 * towards the latest raw ETA, so speed changes do not make it jump up and down. It never goes back up: when the
 * vehicle is slower than expected the countdown just slows down.
 */
export const steadyEta = (prev: { value: number; t: number } | null, raw: number | null, t: number, pull = 0.08): { value: number; t: number } | null => {
  if (raw === null) return prev ? { value: Math.max(0, prev.value - (t - prev.t)), t } : null;
  if (!prev || raw === 0) return { value: raw, t };
  const elapsed = Math.max(0, t - prev.t);
  const ticked = Math.max(0, prev.value - elapsed);
  // corrections downwards are free; upwards at most half the elapsed time, so the countdown never goes back up
  const correction = Math.min((raw - ticked) * pull, elapsed / 2);
  return { value: Math.max(0, ticked + correction), t };
};
