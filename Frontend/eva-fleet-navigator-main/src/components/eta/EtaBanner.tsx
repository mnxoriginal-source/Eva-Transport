import { Clock, SatelliteDish, CheckCircle2, UserX } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { TripEtaDto } from "@/lib/types";
import { etaMinutes } from "./useTripEta";

/** The employee's own arrival line: "Your bus arrives in ~X min", or "Waiting for GPS" when no number can be given. */
export const WorkerEta = ({ eta, employeeId, compact = false }: { eta: TripEtaDto | undefined; employeeId: number | null | undefined; compact?: boolean }) => {
  const { t } = useLanguage();
  if (!eta || eta.status === "NotRunning" || !employeeId) return null;
  const mine = eta.stops.find((s) => s.employeeId === employeeId);
  if (!mine) return null;
  let icon = <Clock className="w-4 h-4 shrink-0" />, text: string, tone = "border-primary/40 bg-primary/10 text-primary";
  if (mine.pickupStatus === "PickedUp" || mine.pickupStatus === "DroppedOff") { icon = <CheckCircle2 className="w-4 h-4 shrink-0" />; text = t("eta.pickedUp"); tone = "border-success/40 bg-success/10 text-success"; }
  else if (mine.pickupStatus === "Absent") { icon = <UserX className="w-4 h-4 shrink-0" />; text = t("eta.absent"); tone = "border-border bg-secondary text-muted-foreground"; }
  else if (eta.status === "Ok" && mine.etaSeconds !== null) text = mine.etaSeconds < 60 ? t("eta.arrivingNow") : t("eta.arrivesIn").replace("{min}", String(etaMinutes(mine.etaSeconds)));
  else { icon = <SatelliteDish className="w-4 h-4 shrink-0" />; text = t("eta.waitingForGps"); tone = "border-warning/40 bg-warning/10 text-warning"; }
  return (
    <div className={`rounded-xl border ${tone} ${compact ? "px-3 py-1.5 text-xs" : "px-4 py-3 text-sm"} font-semibold flex items-center gap-2`} role="status" data-testid="worker-eta">
      {icon} <span>{text}</span>
    </div>
  );
};

/** The bus driver's next stop and its ETA. */
export const NextStopEta = ({ eta }: { eta: TripEtaDto | undefined }) => {
  const { t } = useLanguage();
  if (!eta || eta.status === "NotRunning") return null;
  // Without a fresh GPS fix the server names no next stop; fall back to the first worker still waiting,
  // so "All pickups done" only shows when nobody is waiting.
  const firstWaiting = eta.stops.filter((s) => s.pickupStatus === "Waiting").sort((a, b) => a.order - b.order)[0];
  const next = eta.stops.find((s) => s.employeeId === eta.nextStopEmployeeId) ?? firstWaiting;
  const text = !next ? t("eta.allPickedUp")
    : eta.status === "Ok" && next.etaSeconds !== null
      ? t("eta.nextStop").replace("{stop}", `${next.name} · ${next.pickupLocation}`).replace("{min}", String(etaMinutes(next.etaSeconds)))
      : t("eta.nextStopNoNumber").replace("{stop}", `${next.name} · ${next.pickupLocation}`);
  return (
    <div className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm font-semibold text-primary flex items-center gap-2" role="status" data-testid="next-stop-eta">
      {next && eta.status !== "Ok" ? <SatelliteDish className="w-4 h-4 shrink-0" /> : <Clock className="w-4 h-4 shrink-0" />} <span>{text}</span>
    </div>
  );
};
