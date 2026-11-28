import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/DashboardLayout";
import StatCard from "@/components/StatCard";
import LiveMap from "@/components/LiveMap";
import QuickMessage from "@/components/QuickMessage";
import ActivityFeed from "@/components/ActivityFeed";
import MessagesPanel from "@/components/MessagesPanel";
import DataState, { Badge } from "@/components/common/DataState";
import { statusVariant } from "@/lib/status";
import { ReportForm, ReportsPanel } from "@/components/reports/Reports";
import { Bus, Clock, MapPin, Bell } from "lucide-react";
import { useLanguage, TranslationKey } from "@/contexts/LanguageContext";
import { api } from "@/lib/api";
import { formatDateTime, formatTime, timeAgo } from "@/lib/format";
import { pickupStatusKey } from "@/lib/labels";
import { useTripEta } from "@/components/eta/useTripEta";
import { WorkerEta } from "@/components/eta/EtaBanner";
import type { EmployeeDashboardDto } from "@/lib/types";

const WorkerDashboard = () => {
  const { t, language } = useLanguage();
  const q = useQuery({ queryKey: ["dashboard", "employee"], queryFn: () => api.get<EmployeeDashboardDto>("/api/dashboard/employee"), refetchInterval: 60_000 });
  const d = q.data;
  const next = d?.nextTrip;
  const eta = useTripEta(next?.trip.id, next?.trip.busId);
  const myEta = <WorkerEta eta={eta.data} employeeId={d?.employee?.id} compact />;

  return (
    <DashboardLayout>
      {(tab) => {
        if (tab === "map") return <LiveMap height="h-[calc(100vh-10rem)]" showTrucks={false} followVehicle={next ? { type: "Bus", id: next.trip.busId } : null} followLabel="map.followMyBus" overlay={myEta} />;
        if (tab === "messages") return <MessagesPanel />;
        if (tab === "notifications") return <ActivityFeed full />;
        if (tab === "report") return (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            <ReportForm defaultType="EmployeeRequest" busTripId={next?.trip.id} />
            <ReportsPanel title="reports.mine" allowCreate={false} />
          </div>
        );
        return (
          <DataState isLoading={q.isLoading} error={q.error} onRetry={() => q.refetch()}>
            <div className="space-y-6">
              {d && !d.employee && <div className="glass-card p-4 text-sm text-warning">{t("dash.notLinked")}</div>}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard icon={Bus} label={t("worker.nextbus")} value={next?.trip.busPlateNumber ?? "—"}
                  change={next ? t(`tripStatus.${next.trip.status}` as TranslationKey) : undefined} positive={next?.trip.status !== "Delayed"} delay={0} />
                <StatCard icon={Clock} label={t("worker.eta")} value={next ? formatTime(next.trip.startTime, language) : "—"} delay={0.1} />
                <StatCard icon={MapPin} label={t("worker.stop")} value={d?.employee?.pickupLocation ?? "—"} delay={0.2} />
                <StatCard icon={Bell} label={t("worker.alerts")} value={d?.unreadNotifications ?? 0} delay={0.3} />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  <LiveMap showTrucks={false} followVehicle={next ? { type: "Bus", id: next.trip.busId } : null} followLabel="map.followMyBus" overlay={myEta} />
                  <div className="glass-card p-5 space-y-3">
                    <h3 className="font-display font-semibold">{t("trips.current")}</h3>
                    {!next ? <p className="text-sm text-muted-foreground">{t("dash.noTrip")}</p> : (
                      <div className="space-y-2 text-sm">
                        <WorkerEta eta={eta.data} employeeId={d?.employee?.id} />
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">#{next.trip.id} {next.trip.routeName ?? ""}</span>
                          <Badge variant={statusVariant(next.trip.status)}>{t(`tripStatus.${next.trip.status}` as TranslationKey)}</Badge>
                          <Badge variant={statusVariant(next.pickupStatus)}>{t("dash.yourStatus")}: {t(pickupStatusKey[next.pickupStatus])}</Badge>
                        </div>
                        <p className="text-muted-foreground">{formatDateTime(next.trip.startTime, language)} · {next.trip.start?.name ?? "—"} → {next.trip.destination?.name ?? "—"}</p>
                        <p data-testid="next-trip-bus">{t("field.bus")}: <span className="font-medium">{next.trip.busPlateNumber}</span></p>
                        <p data-testid="next-trip-driver">{t("field.driver")}: {next.trip.busDriverName ?? "—"}
                          {next.trip.busDriverPhone && <> · <a href={`tel:${next.trip.busDriverPhone}`} className="text-primary hover:underline">{next.trip.busDriverPhone}</a></>}
                        </p>
                        <p data-testid="next-trip-departure">{t("worker.departure")}: <span className="font-medium">{formatDateTime(next.trip.startTime, language)}</span></p>
                        <p data-testid="next-trip-pickup">{t("worker.stop")}: <span className="font-medium">{d?.employee?.pickupLocation ?? "—"}</span></p>
                        <p className="text-xs text-muted-foreground">
                          {next.busLocation?.hasLocation ? `${t("map.lastUpdate")}: ${timeAgo(next.busLocation.lastLocationAt, language)}` : t("map.noGpsVehicle")}
                        </p>
                        {next.trip.statusNote && <p className="text-xs text-warning">{next.trip.statusNote}</p>}
                      </div>
                    )}
                    {(d?.upcomingTrips.length ?? 0) > 0 && <h4 className="text-xs uppercase tracking-wider text-muted-foreground pt-2">{t("trips.upcoming")}</h4>}
                    {d?.upcomingTrips.map((u) => (
                      <p key={u.id} className="text-sm">{formatDateTime(u.startTime, language)} · {u.busPlateNumber}</p>
                    ))}
                  </div>
                </div>
                <div className="space-y-6">
                  <QuickMessage />
                  <ActivityFeed />
                </div>
              </div>
            </div>
          </DataState>
        );
      }}
    </DashboardLayout>
  );
};

export default WorkerDashboard;
