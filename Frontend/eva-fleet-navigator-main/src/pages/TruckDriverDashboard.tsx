import DashboardLayout from "@/components/DashboardLayout";
import StatCard from "@/components/StatCard";
import LiveMap from "@/components/LiveMap";
import ActivityFeed from "@/components/ActivityFeed";
import MessagesPanel from "@/components/MessagesPanel";
import LocationSharing from "@/components/LocationSharing";
import DataState, { Badge } from "@/components/common/DataState";
import { statusVariant } from "@/lib/status";
import { ReportForm, ReportsPanel } from "@/components/reports/Reports";
import { Package, Navigation, Clock, CheckCircle, Play, Flag, Pause } from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLanguage, TranslationKey } from "@/contexts/LanguageContext";
import { api, errorMessage } from "@/lib/api";
import { formatTime } from "@/lib/format";
import type { TripStatus, TruckDriverDashboardDto, TruckTripDto } from "@/lib/types";

const TruckDriverDashboard = () => {
  const { t, language } = useLanguage();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["dashboard", "truck-driver"], queryFn: () => api.get<TruckDriverDashboardDto>("/api/dashboard/truck-driver"), refetchInterval: 60_000 });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: TripStatus }) => api.patch<TruckTripDto>(`/api/truck-trips/${id}/status`, { status }),
    onSuccess: (r) => { toast.success(`${t("bus.status.updated")} ${t(`tripStatus.${r.status}` as TranslationKey)}`); qc.invalidateQueries({ queryKey: ["dashboard", "truck-driver"] }); qc.invalidateQueries({ queryKey: ["map"] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const d = q.data;
  const myTruckId = d?.currentTrip?.truckId ?? d?.trucks[0]?.id;
  const myTruck = myTruckId ? { type: "Truck" as const, id: myTruckId } : null;
  const deliveries = [...(d?.todayTrips ?? []), ...(d?.upcomingTrips ?? [])];
  const next = deliveries.find((x) => x.status === "Scheduled" || x.status === "InProgress" || x.status === "Delayed");

  const actions = (trip: TruckTripDto) => {
    const btn = (status: TripStatus, Icon: React.ElementType, label: TranslationKey) => (
      <button key={status} disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: trip.id, status })} className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-secondary hover:bg-secondary/70">
        <Icon className="w-3.5 h-3.5" /> {t(label)}
      </button>
    );
    if (trip.status === "Scheduled") return [btn("InProgress", Play, "trips.start")];
    if (trip.status === "InProgress") return [btn("Delayed", Pause, "bus.delayed"), btn("Completed", Flag, "trips.complete")];
    if (trip.status === "Delayed") return [btn("InProgress", Play, "trips.resume"), btn("Completed", Flag, "trips.complete")];
    return [];
  };

  return (
    <DashboardLayout>
      {(tab) => (
        <DataState isLoading={q.isLoading} error={q.error} onRetry={() => q.refetch()}>
          {(() => {
            if (tab === "map") return <LiveMap showWorkers={false} showBuses={false} height="h-[calc(100vh-10rem)]" followVehicle={myTruck} />;
            if (tab === "messages") return <MessagesPanel />;
            if (tab === "reports") return (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
                <ReportForm defaultType="TruckMaintenance" truckTripId={d?.currentTrip?.id} />
                <ReportsPanel title="reports.mine" allowCreate={false} />
              </div>
            );
            if (tab === "deliveries") return (
              <div className="glass-card p-5">
                <h3 className="font-display font-semibold mb-4">{t("truck.deliveries")}</h3>
                <div className="space-y-3">
                  {deliveries.length === 0 && <p className="text-sm text-muted-foreground">{t("trips.none")}</p>}
                  {deliveries.map((x) => (
                    <div key={x.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg bg-secondary/50">
                      <div>
                        <p className="text-sm font-medium">{x.destination?.name ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">{x.reference} · {t("truck.plannedEnd")}: {formatTime(x.endTime, language)} · {x.truckPlateNumber}{x.cargoDescription ? ` · ${x.cargoDescription}` : ""}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={statusVariant(x.status)}>{t(`tripStatus.${x.status}` as TranslationKey)}</Badge>
                        {actions(x)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
            return (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatCard icon={Package} label={t("truck.today")} value={d?.todayTrips.length ?? 0} delay={0} />
                  <StatCard icon={CheckCircle} label={t("truck.completed")} value={d?.completedToday ?? 0}
                    change={d && d.todayTrips.length ? `${Math.round((d.completedToday / d.todayTrips.length) * 100)}%` : undefined} positive delay={0.1} />
                  <StatCard icon={Navigation} label={t("dash.plannedDistance")} value={d?.plannedDistanceKmToday !== null && d?.plannedDistanceKmToday !== undefined ? `${d.plannedDistanceKmToday} ${t("dash.km")}` : "—"} delay={0.2} />
                  <StatCard icon={Clock} label={t("truck.nextstop")} value={next ? formatTime(next.endTime, language) : "—"} delay={0.3} />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2">
                    <LiveMap showWorkers={false} showBuses={false} followVehicle={myTruck} />
                  </div>
                  <div className="space-y-6">
                    <LocationSharing vehicles={d?.trucks ?? []} />
                    <ActivityFeed />
                  </div>
                </div>
              </div>
            );
          })()}
        </DataState>
      )}
    </DashboardLayout>
  );
};

export default TruckDriverDashboard;
