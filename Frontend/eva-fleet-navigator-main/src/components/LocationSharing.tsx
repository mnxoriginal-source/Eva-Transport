import { useEffect, useRef, useState } from "react";
import { AlertTriangle, MapPin, Satellite, SatelliteDish, Sun } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { api, errorMessage } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { VehicleDto, VehicleLocationDto } from "@/lib/types";

const MIN_INTERVAL_MS = 10_000;

type WakeLockState = "off" | "on" | "unsupported" | "failed";
interface WakeLockSentinelLike { release: () => Promise<void>; addEventListener: (t: "release", h: () => void) => void }

/**
 * Keeps the screen on while sharing (Screen Wake Lock API). The browser releases the lock whenever the page is
 * hidden, so it is requested again when the driver comes back to the page.
 */
const useWakeLock = (active: boolean): WakeLockState => {
  const [state, setState] = useState<WakeLockState>("off");
  useEffect(() => {
    if (!active) { setState("off"); return; }
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLockSentinelLike> } }).wakeLock;
    if (!wl) { setState("unsupported"); return; }
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        sentinel = await wl.request("screen");
        if (cancelled) { void sentinel.release(); return; }
        setState("on");
        sentinel.addEventListener("release", () => { if (!cancelled) setState("off"); });
      } catch { if (!cancelled) setState("failed"); }
    };
    void request();
    const onVisible = () => { if (document.visibilityState === "visible") void request(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { cancelled = true; document.removeEventListener("visibilitychange", onVisible); void sentinel?.release(); };
  }, [active]);
  return state;
};
const storageKey = (type: string, id: number) => `eva-gps-sharing:${type}:${id}`;

/**
 * Real GPS source: the driver's own device (browser Geolocation API). Fixes are sent to
 * POST /api/locations at most every 10 s and only while the driver explicitly shares.
 */
const LocationSharing = ({ vehicles }: { vehicles: VehicleDto[] }) => {
  const { t, language } = useLanguage();
  const [vehicleKey, setVehicleKey] = useState<string>(vehicles[0] ? `${vehicles[0].vehicleType}:${vehicles[0].id}` : "");
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState<VehicleLocationDto | null>(null);
  const watchId = useRef<number | null>(null);
  const wakeLock = useWakeLock(sharing);
  const lastSent = useRef(0);

  const [type, idStr] = vehicleKey.split(":");
  const vehicleId = Number(idStr);
  const supported = typeof navigator !== "undefined" && "geolocation" in navigator;
  const secure = typeof window === "undefined" || window.isSecureContext;

  useEffect(() => {
    if (!vehicleKey && vehicles[0]) setVehicleKey(`${vehicles[0].vehicleType}:${vehicles[0].id}`);
  }, [vehicles, vehicleKey]);

  const stop = () => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setSharing(false);
    if (vehicleKey) localStorage.removeItem(storageKey(type, vehicleId));
  };

  const start = () => {
    setError("");
    if (!supported) return setError(t("gps.unsupported"));
    if (!secure) return setError(t("gps.secure"));
    watchId.current = navigator.geolocation.watchPosition(
      async (pos) => {
        if (Date.now() - lastSent.current < MIN_INTERVAL_MS) return;
        lastSent.current = Date.now();
        try {
          const res = await api.post<VehicleLocationDto>("/api/locations", {
            vehicleType: type, vehicleId,
            latitude: pos.coords.latitude, longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy ?? null,
            speedKmh: pos.coords.speed !== null && pos.coords.speed >= 0 ? pos.coords.speed * 3.6 : null,
            heading: pos.coords.heading !== null && !Number.isNaN(pos.coords.heading) ? pos.coords.heading : null,
            recordedAt: new Date(pos.timestamp).toISOString(),
          });
          setLast(res);
          setError("");
        } catch (e) {
          setError(errorMessage(e));
        }
      },
      (err) => {
        setError(err.code === err.PERMISSION_DENIED ? t("gps.denied") : err.message);
        if (err.code === err.PERMISSION_DENIED) stop();
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
    );
    setSharing(true);
    localStorage.setItem(storageKey(type, vehicleId), "1");
  };

  // Resume sharing after a page reload if the driver had it switched on.
  useEffect(() => {
    if (vehicleKey && localStorage.getItem(storageKey(type, vehicleId)) === "1" && !sharing) start();
    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicleKey]);

  if (vehicles.length === 0) return (
    <div className="glass-card p-5 text-sm text-muted-foreground flex items-center gap-2"><SatelliteDish className="w-4 h-4" />{t("trips.noVehicle")}</div>
  );

  return (
    <div className="glass-card p-5 space-y-3">
      <h3 className="font-display font-semibold flex items-center gap-2"><Satellite className="w-4 h-4 text-primary" />{t("gps.title")}</h3>
      <p className="text-xs text-muted-foreground">{t("gps.desc")}</p>
      {vehicles.length > 1 && (
        <select className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm" value={vehicleKey} disabled={sharing} onChange={(e) => setVehicleKey(e.target.value)}>
          {vehicles.map((v) => <option key={`${v.vehicleType}:${v.id}`} value={`${v.vehicleType}:${v.id}`}>{v.plateNumber}</option>)}
        </select>
      )}
      <button onClick={sharing ? stop : start}
        className={`w-full flex items-center justify-center gap-2 p-3 rounded-lg border text-sm font-medium transition-all ${sharing ? "bg-success/10 text-success border-success/30" : "bg-primary/10 text-primary border-primary/20"}`}>
        <MapPin className={`w-4 h-4 ${sharing ? "animate-pulse" : ""}`} /> {sharing ? `${t("gps.sharing")} · ${t("gps.stop")}` : t("gps.start")}
      </button>
      {sharing && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-2.5 text-xs space-y-1" role="status" data-testid="gps-keep-open">
          <p className="font-semibold flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-warning" /> {t("gps.keepOpen")}</p>
          <p className="flex items-center gap-1.5 text-muted-foreground"><Sun className="w-3.5 h-3.5" /> {t(wakeLock === "on" ? "gps.screenOn" : wakeLock === "off" ? "gps.screenOff" : "gps.screenUnsupported")}</p>
        </div>
      )}
      {last && <p className="text-xs text-muted-foreground">{t("gps.lastSent")}: {timeAgo(last.recordedAt, language)} ({last.latitude.toFixed(5)}, {last.longitude.toFixed(5)})</p>}
      {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
    </div>
  );
};

export default LocationSharing;
