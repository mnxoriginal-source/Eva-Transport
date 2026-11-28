/**
 * Lazily loaded demos: Leaflet, recharts and the route data are only downloaded when a demo is shown, never with the
 * landing page. The placeholder has the size of the demo, so nothing shifts when it arrives.
 */
import { ComponentType, ReactNode, Suspense, lazy } from "react";
import { Loader2 } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { UserRole } from "@/contexts/AuthContext";
import type { DemoId } from "@/features/registry";

const ArrivalDemo = lazy(() => import("./ArrivalDemo"));
const map = <P,>(name: "PickupRunDemo" | "DeliveryRunDemo" | "PlannedVsActualDemo" | "FollowModeDemo" | "TrackingDemo") =>
  lazy(() => import("./MapDemos").then((m) => ({ default: m[name] as unknown as ComponentType<P> })));
const scripted = <P,>(name: "QuickMessageDemo" | "StopRequestDemo" | "ReportFlowDemo" | "StatusBroadcastDemo" | "AlertFeedDemo") =>
  lazy(() => import("./ScriptedDemos").then((m) => ({ default: m[name] as unknown as ComponentType<P> })));

const PickupRunDemo = map<{ showSchedule?: boolean }>("PickupRunDemo");
const DeliveryRunDemo = map<{ variant?: "run" | "checkpoints" | "cargo" }>("DeliveryRunDemo");
const PlannedVsActualDemo = map<object>("PlannedVsActualDemo");
const FollowModeDemo = map<{ vehicle?: "bus" | "truck" }>("FollowModeDemo");
const TrackingDemo = map<object>("TrackingDemo");
const QuickMessageDemo = scripted<{ variant?: "worker" | "driver" | "truck" }>("QuickMessageDemo");
const StopRequestDemo = scripted<object>("StopRequestDemo");
const ReportFlowDemo = scripted<{ variant?: "worker" | "truck" }>("ReportFlowDemo");
const StatusBroadcastDemo = scripted<object>("StatusBroadcastDemo");
const AlertFeedDemo = scripted<object>("AlertFeedDemo");
const AnalyticsDemo = lazy(() => import("./AnalyticsDemo"));

const Placeholder = ({ kind }: { kind: "map" | "panel" }) => {
  const { t } = useLanguage();
  return kind === "map" ? (
    <div className="grid gap-4 lg:grid-cols-[1fr_16rem]" aria-busy="true">
      <div className="h-[340px] sm:h-[440px] rounded-2xl border border-border/30 bg-card/50 animate-pulse flex items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin me-2" /> {t("demo.loadingMap")}
      </div>
      <div className="hidden lg:block h-[280px] rounded-xl border border-border/30 bg-card/50 animate-pulse" />
    </div>
  ) : (
    <div className="h-[26rem] rounded-2xl border border-border/30 bg-card/50 animate-pulse flex items-center justify-center text-sm text-muted-foreground" aria-busy="true">
      <Loader2 className="w-4 h-4 animate-spin me-2" /> {t("common.loading")}
    </div>
  );
};

const demos: Record<DemoId, { kind: "map" | "panel"; el: () => ReactNode }> = {
  arrival: { kind: "map", el: () => <ArrivalDemo /> },
  "arrival-countdown": { kind: "map", el: () => <ArrivalDemo /> },
  "arrival-timeline": { kind: "map", el: () => <ArrivalDemo showTimeline /> },
  "quick-message": { kind: "panel", el: () => <QuickMessageDemo variant="worker" /> },
  "stop-request": { kind: "panel", el: () => <StopRequestDemo /> },
  "report-flow": { kind: "panel", el: () => <ReportFlowDemo variant="worker" /> },
  "pickup-run": { kind: "map", el: () => <PickupRunDemo /> },
  "pickup-schedule": { kind: "map", el: () => <PickupRunDemo showSchedule /> },
  "planned-vs-actual": { kind: "map", el: () => <PlannedVsActualDemo /> },
  "status-broadcast": { kind: "panel", el: () => <StatusBroadcastDemo /> },
  "quick-message-driver": { kind: "panel", el: () => <QuickMessageDemo variant="driver" /> },
  "follow-mode": { kind: "map", el: () => <FollowModeDemo vehicle="bus" /> },
  "delivery-run": { kind: "map", el: () => <DeliveryRunDemo variant="run" /> },
  "delivery-checkpoints": { kind: "map", el: () => <DeliveryRunDemo variant="checkpoints" /> },
  "report-flow-truck": { kind: "panel", el: () => <ReportFlowDemo variant="truck" /> },
  "quick-message-truck": { kind: "panel", el: () => <QuickMessageDemo variant="truck" /> },
  "delivery-cargo": { kind: "map", el: () => <DeliveryRunDemo variant="cargo" /> },
  "follow-mode-truck": { kind: "map", el: () => <FollowModeDemo vehicle="truck" /> },
  "fleet-map": { kind: "map", el: () => <TrackingDemo /> },
  "planned-route": { kind: "map", el: () => <PlannedVsActualDemo /> },
  analytics: { kind: "panel", el: () => <AnalyticsDemo /> },
  alerts: { kind: "panel", el: () => <AlertFeedDemo /> },
};

/** The demo of a feature page. */
export const DemoView = ({ demo }: { demo: DemoId }) => {
  const d = demos[demo];
  return <Suspense fallback={<Placeholder kind={d.kind} />}>{d.el()}</Suspense>;
};

/** The "Live Preview" of /intro/:role. */
export const RolePreview = ({ role }: { role: UserRole }) => (
  <DemoView demo={role === "worker" ? "arrival" : role === "bus-driver" ? "pickup-run" : "delivery-run"} />
);
