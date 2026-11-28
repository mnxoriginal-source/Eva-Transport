/** Demo routes on real Cairo streets, generated once by scripts/build-demo-routes.mjs (never fetched at runtime). */
import nasr from "./bus-nasr-heliopolis.json";
import maadi from "./bus-maadi-smart-village.json";
import october from "./truck-october-ring-road.json";
import { LatLng, PreparedPath, preparePath } from "../geo";

export interface RouteFileStop { kind: "start" | "stop" | "checkpoint" | "end"; name: { en: string; ar: string }; lat: number; lng: number; index: number }
interface RouteFile { id: string; vehicle: "bus" | "truck"; plate: { en: string; ar: string }; distanceM: number; stops: RouteFileStop[]; path: number[][] }

export interface DemoStop extends RouteFileStop { distance: number }
export interface DemoRoute { id: string; vehicle: "bus" | "truck"; plate: { en: string; ar: string }; path: PreparedPath; stops: DemoStop[] }

export const DEMO_ROUTES = [nasr, maadi, october] as unknown as RouteFile[];
export type DemoRouteId = "bus-nasr-heliopolis" | "bus-maadi-smart-village" | "truck-october-ring-road";

const cache = new Map<string, DemoRoute>();

export const loadRoute = (id: DemoRouteId | string): DemoRoute => {
  const hit = cache.get(id);
  if (hit) return hit;
  const f = DEMO_ROUTES.find((r) => r.id === id);
  if (!f) throw new Error(`Unknown demo route ${id}`);
  const path = preparePath(f.path.map((p) => [p[0], p[1]] as LatLng));
  const route: DemoRoute = { id: f.id, vehicle: f.vehicle, plate: f.plate, path, stops: f.stops.map((s) => ({ ...s, distance: path.cum[s.index] })) };
  cache.set(id, route);
  return route;
};
