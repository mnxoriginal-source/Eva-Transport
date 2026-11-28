import DashboardLayout from "@/components/DashboardLayout";
import StatCard from "@/components/StatCard";
import LiveMap from "@/components/LiveMap";
import ActivityFeed from "@/components/ActivityFeed";
import MessagesPanel from "@/components/MessagesPanel";
import LocationSharing from "@/components/LocationSharing";
import DataState, { Badge } from "@/components/common/DataState";
import { statusVariant } from "@/lib/status";
import { ReportForm, ReportsPanel } from "@/components/reports/Reports";
import { motion } from "framer-motion";
import { Users, Navigation, Clock, CheckCircle, AlertTriangle, CloudRain, Wrench, Play, Flag, Bus } from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLanguage, TranslationKey } from "@/contexts/LanguageContext";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime, formatTime } from "@/lib/format";
import { pickupStatusKey } from "@/lib/labels";
import { useTripEta } from "@/components/eta/useTripEta";
import { NextStopEta } from "@/components/eta/EtaBanner";
import type { BusDriverDashboardDto, BusTripDto, PickupStatus, TripStatus } from "@/lib/types";

const TripCard = ({ trip }: { trip: BusTripDto }) => {
  const { t, language } = useLanguage();
  return (
    <div className="flex items-center justify-between p-4 rounded-lg bg-secondary/50 gap-3">
      <div className="min-w-0">
        <p className="text-sm font-medium truncate">#{trip.id} {trip.routeName ?? ""} · {trip.busPlateNumber}</p>
        <p className="text-xs text-muted-foreground truncate">{formatDateTime(trip.startTime, language)} → {formatTime(trip.endTime, language)} · {trip.start?.name ?? "—"} → {trip.destination?.name ?? "—"}</p>
      </div>
      <Badge variant={statusVariant(trip.status)}>{t(`tripStatus.${trip.status}` as TranslationKey)}</Badge>
    </div>
  );
};

const BusDriverDashboard = () => {
  const { t, language } = useLanguage();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["dashboard", "bus-driver"], queryFn: () => api.get<BusDriverDashboardDto>("/api/dashboard/bus-driver"), refetchInterval: 60_000 });
  const trip = q.data?.currentTrip ?? null;
  const running = trip?.status === "InProgress" || trip?.status === "Delayed";
  const myBusId = trip?.busId ?? q.data?.buses[0]?.id;
  const eta = useTripEta(running ? trip?.id : null, trip?.busId);
  const myBus = myBusId ? { type: "Bus" as const, id: myBusId } : null;
  const refresh = () => { qc.invalidateQueries({ queryKey: ["dashboard", "bus-driver"] }); qc.invalidateQueries({ queryKey: ["map"] }); };

  const setStatus = useMutation({
    mutationFn: ({ status, note }: { status: TripStatus; note?: string }) => api.patch<BusTripDto>(`/api/bus-trips/${trip!.id}/status`, { status, note: note ?? null }),
    onSuccess: (r) => { toast.success(`${t("bus.status.updated")} ${t(`tripStatus.${r.status}` as TranslationKey)}`); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const breakdown = useMutation({
    mutationFn: async () => {
      await api.post("/api/reports", { type: "VehicleBreakdown", title: t("bus.breakdownTitle").replace("{plate}", trip!.busPlateNumber), description: t("bus.breakdownDesc").replace("{id}", String(trip!.id)), priority: "Critical", busId: trip!.busId, busTripId: trip!.id });
      if (trip!.status !== "Scheduled") await api.patch(`/api/bus-trips/${trip!.id}/status`, { status: "Delayed", note: t("bus.breakdown") });
    },
    onSuccess: () => { toast.success(t("trips.breakdownReported")); refresh(); qc.invalidateQueries({ queryKey: ["reports"] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const pickup = useMutation({
    mutationFn: ({ employeeId, status }: { employeeId: number; status: PickupStatus }) => api.patch(`/api/bus-trips/${trip!.id}/employees/${employeeId}/pickup`, { status }),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  });

  const employees = trip?.employees ?? [];
  const pickedUp = employees.filter((e) => e.pickupStatus === "PickedUp" || e.pickupStatus === "DroppedOff").length;
  const remaining = employees.filter((e) => e.pickupStatus === "Waiting").length;
  const progress = employees.length ? Math.round(((employees.length - remaining) / employees.length) * 100) : 0;

  const statusOptions: { labelKey: TranslationKey; icon: React.ElementType; color: string; run: () => void; disabled?: boolean }[] = [
    { labelKey: trip?.status === "Delayed" ? "trips.resume" : "bus.ontime", icon: CheckCircle, color: "bg-success/10 text-success border-success/20",
      run: () => setStatus.mutate({ status: "InProgress" }), disabled: trip?.status === "InProgress" },
    { labelKey: "bus.delayed", icon: Clock, color: "bg-warning/10 text-warning border-warning/20", run: () => setStatus.mutate({ status: "Delayed", note: t("bus.delayed") }) },
    { labelKey: "bus.blocked", icon: AlertTriangle, color: "bg-destructive/10 text-destructive border-destructive/20", run: () => setStatus.mutate({ status: "Delayed", note: t("bus.blocked") }) },
    { labelKey: "bus.traffic", icon: CloudRain, color: "bg-muted text-muted-foreground border-border", run: () => setStatus.mutate({ status: "Delayed", note: t("bus.traffic") }) },
    { labelKey: "bus.breakdown", icon: Wrench, color: "bg-destructive/10 text-destructive border-destructive/20", run: () => breakdown.mutate() },
  ];


  return (
    <DashboardLayout>
      {(tab) => (
        <DataState isLoading={q.isLoading} error={q.error} onRetry={() => q.refetch()}>
          {(() => {
            if (tab === "map") return <LiveMap height="h-[calc(100vh-10rem)]" showTrucks={false} followVehicle={myBus} />;
            if (tab === "messages") return <MessagesPanel />;
            if (tab === "reports") return (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
                <ReportForm defaultType="BusMaintenance" busTripId={trip?.id} />
                <ReportsPanel title="reports.mine" allowCreate={false} />
              </div>
            );
            if (tab === "workers") return (
              <div className="glass-card p-5">
                <h3 className="font-display font-semibold mb-4">{t("bus.picklist")}{trip ? ` · #${trip.id}` : ""}</h3>
                {!trip ? <p className="text-sm text-muted-foreground">{t("trips.none")}</p> : (
                  <div className="space-y-3">
                    {employees.length === 0 && <p className="text-sm text-muted-foreground">{t("common.empty")}</p>}
                    {employees.map((w) => (
                      <div key={w.employeeId} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg bg-secondary/50">
                        <div>
                          <p className="text-sm font-medium">{w.pickupOrder + 1}. {w.name}</p>
                          <p className="text-xs text-muted-foreground">{w.pickupLocation} · {w.phone}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={statusVariant(w.pickupStatus)}>{t(pickupStatusKey[w.pickupStatus])}</Badge>
                          {running && (["PickedUp", "Absent", "DroppedOff"] as PickupStatus[]).filter((s) => s !== w.pickupStatus).map((s) => (
                            <button key={s} disabled={pickup.isPending} onClick={() => pickup.mutate({ employeeId: w.employeeId, status: s })} className="text-xs px-2.5 py-1 rounded-lg bg-secondary hover:bg-secondary/70">
                              {t(pickupStatusKey[s])}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
            if (tab === "status") return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <div className="glass-card p-5">
                  <h3 className="font-display font-semibold mb-4">{t("bus.update.title")}</h3>
                  {!trip ? <p className="text-sm text-muted-foreground">{t("trips.noActive")}</p> : (
                    <div className="space-y-3">
                      <NextStopEta eta={eta.data} />
                      <TripCard trip={trip} />
                      {trip.status === "Scheduled" ? (
                        <button onClick={() => setStatus.mutate({ status: "InProgress" })} disabled={setStatus.isPending} className="w-full flex items-center justify-center gap-2 p-4 rounded-lg bg-primary text-primary-foreground font-medium">
                          <Play className="w-5 h-5" /> {t("trips.start")}
                        </button>
                      ) : (
                        <>
                          {statusOptions.map((s, i) => (
                            <motion.button key={i} whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} onClick={s.run} disabled={s.disabled || setStatus.isPending || breakdown.isPending}
                              className={`w-full flex items-center gap-3 p-4 rounded-lg border ${s.color} transition-all disabled:opacity-50`}>
                              <s.icon className="w-5 h-5" />
                              <span className="text-sm font-medium">{t(s.labelKey)}</span>
                            </motion.button>
                          ))}
                          <button onClick={() => setStatus.mutate({ status: "Completed" })} disabled={setStatus.isPending} className="w-full flex items-center justify-center gap-2 p-4 rounded-lg bg-primary text-primary-foreground font-medium">
                            <Flag className="w-5 h-5" /> {t("trips.complete")}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
                <LocationSharing vehicles={q.data?.buses ?? []} />
              </div>
            );
            return (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatCard icon={Users} label={t("bus.assigned")} value={employees.length} delay={0} />
                  <StatCard icon={Navigation} label={t("bus.stops")} value={remaining} delay={0.1} />
                  <StatCard icon={Clock} label={t("bus.progress")} value={`${progress}%`} change={trip ? `${pickedUp}/${employees.length}` : undefined} positive delay={0.2} />
                  <StatCard icon={CheckCircle} label={t("bus.status")} value={trip ? t(`tripStatus.${trip.status}` as TranslationKey) : "—"} delay={0.3} />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 space-y-6">
                    <LiveMap showWorkers showTrucks={false} followVehicle={myBus} />
                    <div className="glass-card p-5 space-y-3">
                      <h3 className="font-display font-semibold flex items-center gap-2"><Bus className="w-4 h-4 text-primary" />{t("trips.assignedVehicle")}</h3>
                      {q.data?.buses.length ? q.data.buses.map((b) => (
                        <p key={b.id} className="text-sm">{b.plateNumber} · {b.model ?? ""} · {t("field.capacitySeats")}: {b.capacity}</p>
                      )) : <p className="text-sm text-muted-foreground">{t("trips.noVehicle")}</p>}
                      <h4 className="text-xs uppercase tracking-wider text-muted-foreground pt-2">{t("trips.current")}</h4>
                      {trip && <NextStopEta eta={eta.data} />}
                      {trip ? <TripCard trip={trip} /> : <p className="text-sm text-muted-foreground">{t("trips.none")}</p>}
                      {(q.data?.upcomingTrips.length ?? 0) > 0 && <h4 className="text-xs uppercase tracking-wider text-muted-foreground pt-2">{t("trips.upcoming")}</h4>}
                      {q.data?.upcomingTrips.map((u) => <TripCard key={u.id} trip={u} />)}
                    </div>
                  </div>
                  <div className="space-y-6">
                    <LocationSharing vehicles={q.data?.buses ?? []} />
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

export default BusDriverDashboard;
