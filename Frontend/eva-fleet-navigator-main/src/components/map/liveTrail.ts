/** Pure helpers for the live map (unit tested). */
import type { LocationPointDto, RouteDto, VehicleLocationDto } from "@/lib/types";

/** Live points pushed over SignalR, per trip ("Bus-12"), newest last. */
export type LiveTrails = Record<string, LocationPointDto[]>;

export const tripKey = (vehicleType: string, tripId: number) => `${vehicleType}-${tripId}`;

/** Adds one live location to its trip's trail (ignores locations without a trip, duplicates and out-of-order points). */
export const addLivePoint = (trails: LiveTrails, l: VehicleLocationDto): LiveTrails => {
  if (l.tripId === null) return trails;
  const key = tripKey(l.vehicleType, l.tripId);
  const list = trails[key] ?? [];
  const last = list[list.length - 1];
  if (last && new Date(l.recordedAt) <= new Date(last.recordedAt)) return trails;
  return { ...trails, [key]: [...list, { latitude: l.latitude, longitude: l.longitude, speedKmh: l.speedKmh, recordedAt: l.recordedAt }] };
};

/**
 * Each route's actual path = the server's path + the live points received after its last point, so the trail grows
 * as soon as a location arrives instead of waiting for the next refetch.
 */
export const mergeLiveTrails = (routes: RouteDto[], trails: LiveTrails): RouteDto[] => routes.map((r) => {
  const live = trails[tripKey(r.vehicleType, r.tripId)];
  if (!live?.length) return r;
  const lastServer = r.actualPath[r.actualPath.length - 1];
  const after = lastServer ? live.filter((p) => new Date(p.recordedAt) > new Date(lastServer.recordedAt)) : live;
  return after.length ? { ...r, actualPath: [...r.actualPath, ...after] } : r;
});
