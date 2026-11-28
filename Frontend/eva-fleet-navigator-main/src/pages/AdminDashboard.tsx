import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Users, Bus, Truck, AlertTriangle, BarChart3, Route, Wrench, SatelliteDish, Loader2 } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import StatCard from "@/components/StatCard";
import LiveMap from "@/components/LiveMap";
import ActivityFeed from "@/components/ActivityFeed";
import MessagesPanel from "@/components/MessagesPanel";
import DataState, { inputClass } from "@/components/common/DataState";
import { ReportStats, ReportsPanel } from "@/components/reports/Reports";
import { CompaniesPanel, DriversPanel, EmployeesPanel, FleetPanel, MaintenancePanel, TripsPanel, UsersPanel } from "@/components/admin/ManagementPanels";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { API_ROLES, type CompanyDto, type ManagerDashboardDto, type PagedResult, type SystemStatusDto } from "@/lib/types";

const useManagerStats = () => useQuery({ queryKey: ["dashboard", "manager"], queryFn: () => api.get<ManagerDashboardDto>("/api/dashboard/manager"), refetchInterval: 60_000 });

const AnalyticsPanel = () => {
  const { t, language } = useLanguage();
  const q = useManagerStats();
  const d = q.data;
  const max = Math.max(1, ...(d?.last7Days.map((x) => x.scheduled) ?? [1]));
  return (
    <div className="space-y-6">
      <DataState isLoading={q.isLoading} error={q.error} onRetry={() => q.refetch()}>
        {d && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <StatCard icon={BarChart3} label={t("admin.ontimerate")} value={d.onTimeRatePercent !== null ? `${d.onTimeRatePercent}%` : t("dash.noData")} delay={0} />
              <StatCard icon={Bus} label={t("admin.avgtrip")} value={d.averageTripMinutes !== null ? `${d.averageTripMinutes} ${t("dash.minutes")}` : t("dash.noData")} delay={0.1} />
              <StatCard icon={Users} label={t("admin.activeworkers")} value={d.activeEmployees} delay={0.2} />
            </div>
            <div className="glass-card p-6">
              <h3 className="font-display font-semibold mb-1">{t("admin.performance")}</h3>
              <p className="text-xs text-muted-foreground mb-4">{t("dash.tripsCompleted")}</p>
              <div className="grid grid-cols-7 gap-2 h-40 items-end">
                {d.last7Days.map((day) => {
                  const total = (day.scheduled / max) * 100;
                  const done = day.scheduled ? (day.completed / day.scheduled) * 100 : 0;
                  return (
                    <div key={day.date} className="flex flex-col items-center gap-2 h-full justify-end" title={`${day.completed}/${day.scheduled} · on time ${day.onTime}`}>
                      <div className="w-full bg-primary/20 rounded-t-md relative overflow-hidden" style={{ height: `${Math.max(total, 2)}%` }}>
                        <div className="absolute bottom-0 inset-x-0 bg-primary rounded-t-md" style={{ height: `${done}%` }} />
                      </div>
                      <span className="text-xs text-muted-foreground">{new Date(day.date).toLocaleDateString(language === "ar" ? "ar-EG" : "en-GB", { weekday: "short" })}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </DataState>
      <ReportStats />
    </div>
  );
};

const BroadcastDialog = ({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [role, setRole] = useState("");
  const companies = useQuery({ queryKey: ["companies-all"], queryFn: () => api.get<PagedResult<CompanyDto>>("/api/companies?pageSize=100"), enabled: open && user?.role === "admin" });
  const send = useMutation({
    mutationFn: () => api.post<{ recipients: number }>("/api/notifications/broadcast", { title, message, companyId: companyId ? Number(companyId) : null, role: role || null }),
    onSuccess: (r) => { toast.success(`${t("broadcast.sent")} ${r.recipients} ${t("broadcast.recipients")}`); setTitle(""); setMessage(""); onOpenChange(false); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{t("broadcast.title")}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (title.trim().length >= 2 && message.trim().length >= 2) send.mutate(); }}>
          <input className={inputClass} placeholder={t("field.title")} value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} required />
          <textarea className={`${inputClass} min-h-[90px]`} placeholder={t("field.message")} value={message} maxLength={1000} onChange={(e) => setMessage(e.target.value)} required />
          {user?.role === "admin" && (
            <select className={inputClass} value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label={t("field.company")}>
              <option value="">{t("field.company")}: {t("common.all")}</option>
              {companies.data?.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <select className={inputClass} value={role} onChange={(e) => setRole(e.target.value)} aria-label={t("field.role")}>
            <option value="">{t("field.role")}: {t("common.all")}</option>
            {API_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <button disabled={send.isPending} className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60">
            {send.isPending && <Loader2 className="w-4 h-4 animate-spin" />} {t("common.submit")}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

const SettingsPanel = () => {
  const { t, language } = useLanguage();
  const q = useQuery({ queryKey: ["system-status"], queryFn: () => api.get<SystemStatusDto>("/api/dashboard/system-status") });
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="glass-card p-5">
        <h3 className="font-display font-semibold mb-4">{t("settings.system")}</h3>
        <DataState isLoading={q.isLoading} error={q.error} onRetry={() => q.refetch()}>
          {q.data && (
            <dl className="space-y-3 text-sm">
              {([
                ["settings.database", q.data.databaseName],
                ["settings.environment", q.data.environment],
                ["settings.emailProvider", q.data.emailProvider],
                ["settings.emailConfigured", q.data.emailConfigured ? t("common.yes") : t("common.no")],
                ["settings.geocoding", q.data.geocodingProvider],
                ["settings.setupEnabled", q.data.setupEnabled ? t("common.yes") : t("common.no")],
                ["map.lastUpdate", formatDateTime(q.data.serverTimeUtc, language)],
              ] as const).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 p-3 rounded-lg bg-secondary/50"><dt className="text-muted-foreground">{t(k)}</dt><dd className="font-medium">{v}</dd></div>
              ))}
              {q.data.isDevDatabase && <p className="text-xs text-warning" data-testid="dev-db-note">{t("settings.devDatabaseNote")}</p>}
              {q.data.setupEnabled && <p className="text-xs text-warning">{t("settings.setupWarning")}</p>}
            </dl>
          )}
        </DataState>
      </div>
      <ActivityFeed />
    </div>
  );
};

const AdminDashboard = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const stats = useManagerStats();
  const [broadcast, setBroadcast] = useState(false);

  return (
    <DashboardLayout>
      {(tab, setTab) => {
        if (tab === "map") return <LiveMap height="h-[calc(100vh-10rem)]" />;
        if (tab === "users" && isAdmin) return <UsersPanel />;
        if (tab === "companies" && isAdmin) return <CompaniesPanel />;
        if (tab === "employees") return <EmployeesPanel />;
        if (tab === "fleet") return <FleetPanel />;
        if (tab === "drivers") return <DriversPanel />;
        if (tab === "trips") return <TripsPanel />;
        if (tab === "reports") return <ReportsPanel />;
        if (tab === "maintenance") return <MaintenancePanel />;
        if (tab === "analytics") return <AnalyticsPanel />;
        if (tab === "messages") return <MessagesPanel />;
        if (tab === "notifications") return <ActivityFeed full />;
        if (tab === "settings" && isAdmin) return <SettingsPanel />;
        // Dashboard
        const d = stats.data;
        return (
          <div className="space-y-6">
            <DataState isLoading={stats.isLoading} error={stats.error} onRetry={() => stats.refetch()}>
              {d && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatCard icon={Users} label={t("admin.totalworkers")} value={d.totalEmployees} change={`${d.activeEmployees} ${t("common.active")}`} positive delay={0} />
                  <StatCard icon={Bus} label={t("admin.activebuses")} value={`${d.activeBuses}/${d.totalBuses}`} delay={0.1} />
                  <StatCard icon={Truck} label={t("admin.activetrucks")} value={`${d.activeTrucks}/${d.totalTrucks}`} delay={0.2} />
                  <StatCard icon={AlertTriangle} label={t("admin.openreports")} value={d.openReports} delay={0.3} />
                  <StatCard icon={Route} label={t("dash.tripsToday")} value={d.tripsToday} change={`${d.tripsInProgress} ${t("dash.inProgress")}`} positive delay={0.35} />
                  <StatCard icon={Wrench} label={t("dash.openMaintenance")} value={d.openMaintenance} delay={0.4} />
                  <StatCard icon={SatelliteDish} label={t("dash.gpsVehicles")} value={`${d.vehiclesReportingLocation}/${d.totalBuses + d.totalTrucks}`} delay={0.45} />
                  <StatCard icon={Users} label={isAdmin ? t("dash.companies") : t("dash.users")} value={isAdmin ? d.companies : d.totalUsers} delay={0.5} />
                </div>
              )}
            </DataState>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                <LiveMap />
              </div>
              <div className="space-y-6">
                <ActivityFeed />
                <div className="glass-card p-5">
                  <h3 className="font-display font-semibold mb-3">{t("admin.quickactions")}</h3>
                  <div className="space-y-2">
                    <button onClick={() => setTab("trips")} className="w-full text-start p-3 rounded-lg bg-secondary/50 text-sm hover:bg-secondary transition-colors">{t("admin.sendreplacement")}</button>
                    <button onClick={() => setBroadcast(true)} className="w-full text-start p-3 rounded-lg bg-secondary/50 text-sm hover:bg-secondary transition-colors">{t("admin.broadcast")}</button>
                    <button onClick={() => setTab("reports")} className="w-full text-start p-3 rounded-lg bg-secondary/50 text-sm hover:bg-secondary transition-colors">{t("admin.viewreports")}</button>
                  </div>
                </div>
              </div>
            </div>
            <BroadcastDialog open={broadcast} onOpenChange={setBroadcast} />
          </div>
        );
      }}
    </DashboardLayout>
  );
};

export default AdminDashboard;
