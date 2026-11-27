import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Download, Loader2, Paperclip, Plus, Search, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataState, { Badge, Pager, inputClass, statusVariant } from "@/components/common/DataState";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage, TranslationKey } from "@/contexts/LanguageContext";
import { api, errorMessage, qs } from "@/lib/api";
import { formatBytes, formatDateTime, timeAgo } from "@/lib/format";
import {
  PRIORITIES, REPORT_STATUSES, REPORT_TYPES,
  type AttachmentDto, type ContactDto, type PagedResult, type Priority, type ReportDetailDto, type ReportDto, type ReportStatus,
  type ReportType, type ReportStatsDto, type VehicleDto,
} from "@/lib/types";

const typeKey = (x: ReportType) => `reportType.${x}` as TranslationKey;
const statusKey = (x: ReportStatus) => `reportStatus.${x}` as TranslationKey;
const prioKey = (x: Priority) => `priority.${x}` as TranslationKey;

/** Report types each role may submit (mirrors the server rules). */
export function allowedTypes(role: string | undefined): ReportType[] {
  switch (role) {
    case "worker": return ["EmployeeRequest", "Incident", "Operational"];
    case "bus-driver": return ["BusMaintenance", "VehicleBreakdown", "Accident", "Incident", "Operational"];
    case "truck-driver": return ["TruckMaintenance", "VehicleBreakdown", "Accident", "Incident", "Operational"];
    default: return REPORT_TYPES;
  }
}

const nextStatuses: Record<ReportStatus, ReportStatus[]> = {
  Open: ["UnderReview", "Assigned", "InProgress", "Resolved", "Rejected"],
  UnderReview: ["Assigned", "InProgress", "Resolved", "Rejected"],
  Assigned: ["InProgress", "Resolved", "Rejected"],
  InProgress: ["Resolved", "Rejected"],
  Resolved: ["Closed", "InProgress"],
  Rejected: ["Closed", "Open"],
  Closed: [],
};

// ───────────────────────── Create form ─────────────────────────
interface FormProps {
  defaultType?: ReportType;
  busTripId?: number | null;
  truckTripId?: number | null;
  onDone?: () => void;
  compact?: boolean;
}

export const ReportForm = ({ defaultType, busTripId, truckTripId, onDone, compact }: FormProps) => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const qc = useQueryClient();
  const types = allowedTypes(user?.role);
  const [type, setType] = useState<ReportType>(defaultType && types.includes(defaultType) ? defaultType : types[0]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("Medium");
  const [vehicleId, setVehicleId] = useState<string>("");
  const [companyId, setCompanyId] = useState<string>(user?.companyId?.toString() ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");

  const isAdmin = user?.role === "admin";
  const needsBus = type === "BusMaintenance" || (type === "VehicleBreakdown" && user?.role !== "truck-driver");
  const needsTruck = type === "TruckMaintenance" || (type === "VehicleBreakdown" && user?.role === "truck-driver");
  const vehiclePath = needsBus ? "/api/buses" : needsTruck ? "/api/trucks" : null;
  const optionalVehicle = !needsBus && !needsTruck && (user?.role === "bus-driver" || user?.role === "truck-driver" || user?.role === "supervisor" || isAdmin);
  const effectiveVehiclePath = vehiclePath ?? (optionalVehicle ? (user?.role === "truck-driver" ? "/api/trucks" : "/api/buses") : null);

  const companies = useQuery({ queryKey: ["companies-all"], queryFn: () => api.get<PagedResult<{ id: number; name: string }>>("/api/companies?pageSize=100"), enabled: isAdmin });
  const vehicles = useQuery({
    queryKey: ["report-vehicles", effectiveVehiclePath, companyId],
    queryFn: () => api.get<PagedResult<VehicleDto>>(`${effectiveVehiclePath}${qs({ pageSize: 100, companyId: isAdmin ? companyId : undefined })}`),
    enabled: !!effectiveVehiclePath && (!isAdmin || !!companyId),
  });

  useEffect(() => {
    // Drivers usually have exactly one vehicle – preselect it.
    if (!vehicleId && vehicles.data?.items.length === 1 && (needsBus || needsTruck)) setVehicleId(String(vehicles.data.items[0].id));
  }, [vehicles.data, vehicleId, needsBus, needsTruck]);

  const submit = useMutation({
    mutationFn: async () => {
      const usesTruck = effectiveVehiclePath === "/api/trucks";
      const detail = await api.post<ReportDetailDto>("/api/reports", {
        type, title: title.trim(), description: description.trim(), priority,
        companyId: isAdmin ? Number(companyId) : undefined,
        busId: vehicleId && !usesTruck ? Number(vehicleId) : null,
        truckId: vehicleId && usesTruck ? Number(vehicleId) : null,
        busTripId: busTripId ?? null, truckTripId: truckTripId ?? null,
      });
      for (const f of files) await api.upload(`/api/reports/${detail.report.id}/attachments`, f);
      return detail;
    },
    onSuccess: () => {
      toast.success(t("reports.submitted"));
      setTitle(""); setDescription(""); setFiles([]); setError("");
      qc.invalidateQueries({ queryKey: ["reports"] });
      onDone?.();
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3 || description.trim().length < 5) return setError(t("login.error.fields"));
    if ((needsBus || needsTruck) && !vehicleId) return setError(t("common.required") + ` (${t("field.vehicle")})`);
    if (isAdmin && !companyId) return setError(t("common.required") + ` (${t("field.company")})`);
    const tooBig = files.find((f) => f.size > 10 * 1024 * 1024);
    if (tooBig) return setError(`${tooBig.name}: > 10 MB`);
    submit.mutate();
  };

  return (
    <form onSubmit={onSubmit} className={compact ? "space-y-3" : "glass-card p-6 max-w-lg space-y-4"} noValidate>
      {!compact && <h3 className="font-display font-semibold">{t("worker.report.title")}</h3>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1.5">{t("field.type")}</label>
          <select className={inputClass} value={type} onChange={(e) => { setType(e.target.value as ReportType); setVehicleId(""); }}>
            {types.map((x) => <option key={x} value={x}>{t(typeKey(x))}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1.5">{t("field.priority")}</label>
          <select className={inputClass} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{t(prioKey(p))}</option>)}
          </select>
        </div>
      </div>
      {isAdmin && (
        <div>
          <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1.5">{t("field.company")} *</label>
          <select className={inputClass} value={companyId} onChange={(e) => { setCompanyId(e.target.value); setVehicleId(""); }}>
            <option value="">—</option>
            {companies.data?.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      )}
      {effectiveVehiclePath && (
        <div>
          <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1.5">{t("field.vehicle")}{needsBus || needsTruck ? " *" : ""}</label>
          <select className={inputClass} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
            <option value="">{vehicles.isLoading ? t("common.loading") : "—"}</option>
            {vehicles.data?.items.map((v) => <option key={v.id} value={v.id}>{v.plateNumber}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1.5">{t("field.title")} *</label>
        <input className={inputClass} value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div>
        <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1.5">{t("field.description")} *</label>
        <textarea className={`${inputClass} min-h-[110px]`} value={description} maxLength={4000} placeholder={t("worker.report.placeholder")} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
          <Paperclip className="w-4 h-4" /> {t("reports.attach")}
          <input type="file" multiple accept=".jpg,.jpeg,.png,.webp,.pdf" className="hidden" onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 5))} />
        </label>
        {files.length > 0 && <p className="text-xs mt-1">{files.map((f) => f.name).join(", ")}</p>}
      </div>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <button type="submit" disabled={submit.isPending} className="px-6 py-2.5 bg-primary text-primary-foreground rounded-lg font-medium text-sm hover:opacity-90 transition-opacity disabled:opacity-60 inline-flex items-center gap-2">
        {submit.isPending && <Loader2 className="w-4 h-4 animate-spin" />} {t("worker.report.submit")}
      </button>
    </form>
  );
};

// ───────────────────────── Detail dialog ─────────────────────────
const ReportDetail = ({ id, onClose }: { id: number; onClose: () => void }) => {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const qc = useQueryClient();
  const manager = user?.role === "admin" || user?.role === "supervisor";
  const q = useQuery({ queryKey: ["reports", "detail", id], queryFn: () => api.get<ReportDetailDto>(`/api/reports/${id}`) });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: () => api.get<ContactDto[]>("/api/conversations/contacts"), enabled: manager });
  const [note, setNote] = useState("");
  const [resolution, setResolution] = useState("");
  const [assignee, setAssignee] = useState("");

  const done = () => { qc.invalidateQueries({ queryKey: ["reports"] }); setNote(""); };
  const onErr = (e: unknown) => toast.error(errorMessage(e));
  const changeStatus = useMutation({ mutationFn: (status: ReportStatus) => api.post(`/api/reports/${id}/status`, { status, note: note || null, resolutionDetails: resolution || null }), onSuccess: () => { toast.success(t("common.saved")); done(); }, onError: onErr });
  const assign = useMutation({ mutationFn: () => api.post(`/api/reports/${id}/assign`, { assignedToUserId: assignee, note: note || null }), onSuccess: () => { toast.success(t("common.saved")); done(); }, onError: onErr });
  const comment = useMutation({ mutationFn: () => api.post(`/api/reports/${id}/comments`, { note }), onSuccess: done, onError: onErr });
  const upload = useMutation({ mutationFn: (f: File) => api.upload<AttachmentDto>(`/api/reports/${id}/attachments`, f), onSuccess: done, onError: onErr });
  const removeAttachment = useMutation({ mutationFn: (aid: number) => api.del(`/api/reports/${id}/attachments/${aid}`), onSuccess: done, onError: onErr });

  const r = q.data?.report;
  const isAssignee = r?.assignedToUserId === user?.id;
  const statuses = r ? nextStatuses[r.status].filter((s) => manager || (isAssignee && (s === "InProgress" || s === "Resolved"))) : [];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{r ? `#${r.id} · ${r.title}` : t("common.loading")}</DialogTitle></DialogHeader>
        <DataState isLoading={q.isLoading} error={q.error} onRetry={() => q.refetch()}>
          {r && q.data && (
            <div className="space-y-5 text-sm">
              <div className="flex flex-wrap gap-2">
                <Badge variant={statusVariant(r.status)}>{t(statusKey(r.status))}</Badge>
                <Badge variant={statusVariant(r.priority)}>{t(prioKey(r.priority))}</Badge>
                <Badge>{t(typeKey(r.type))}</Badge>
              </div>
              <p className="whitespace-pre-wrap">{r.description}</p>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                <span>{t("field.createdBy")}: <b className="text-foreground">{r.createdByName}</b></span>
                <span>{t("field.createdAt")}: {formatDateTime(r.createdAt, language)}</span>
                <span>{t("field.assignee")}: <b className="text-foreground">{r.assignedToName ?? "—"}</b></span>
                <span>{t("field.vehicle")}: {r.busPlateNumber ?? r.truckPlateNumber ?? "—"}</span>
                {r.companyName && <span>{t("field.company")}: {r.companyName}</span>}
              </div>
              {r.resolutionDetails && <div className="p-3 rounded-lg bg-success/10"><p className="text-xs uppercase text-muted-foreground mb-1">{t("field.resolution")}</p>{r.resolutionDetails}</div>}

              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">{t("field.attachments")}</p>
                <div className="space-y-1">
                  {q.data.attachments.length === 0 && <p className="text-xs text-muted-foreground">{t("common.none")}</p>}
                  {q.data.attachments.map((a) => (
                    <div key={a.id} className="flex items-center justify-between p-2 rounded-lg bg-secondary/40">
                      <span className="truncate">{a.fileName} <span className="text-xs text-muted-foreground">({formatBytes(a.sizeBytes)} · {a.uploadedByName})</span></span>
                      <span className="flex gap-1">
                        <button onClick={() => api.download(`/api/reports/${id}/attachments/${a.id}`, a.fileName).catch(onErr)} className="p-1.5 rounded hover:bg-secondary" aria-label={t("common.download")}><Download className="w-4 h-4" /></button>
                        {(manager || a.uploadedByName === user?.name) && <button onClick={() => removeAttachment.mutate(a.id)} className="p-1.5 rounded hover:bg-destructive/10 text-destructive" aria-label={t("common.delete")}><Trash2 className="w-4 h-4" /></button>}
                      </span>
                    </div>
                  ))}
                </div>
                {r.status !== "Closed" && (
                  <label className="mt-2 inline-flex items-center gap-2 text-xs text-primary cursor-pointer">
                    {upload.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />} {t("reports.attach")}
                    <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ""; }} />
                  </label>
                )}
              </div>

              {r.status !== "Closed" && (
                <div className="space-y-3 p-4 rounded-xl border border-border">
                  <textarea className={`${inputClass} min-h-[60px]`} placeholder={t("field.notes")} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
                  {manager && (
                    <div className="flex flex-wrap gap-2 items-center">
                      <select className={`${inputClass} max-w-xs`} value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label={t("field.assignee")}>
                        <option value="">{t("field.assignee")}…</option>
                        {contacts.data?.filter((c) => c.companyId === r.companyId || c.companyId === null).map((c) => <option key={c.id} value={c.id}>{c.fullName} · {c.role}</option>)}
                        <option value={user!.id}>{user!.name} ({t("chat.you")})</option>
                      </select>
                      <button disabled={!assignee || assign.isPending} onClick={() => assign.mutate()} className="px-3 py-2 rounded-lg bg-secondary text-xs disabled:opacity-50">{t("reports.assign")}</button>
                    </div>
                  )}
                  {statuses.includes("Resolved") && (
                    <textarea className={`${inputClass} min-h-[60px]`} placeholder={t("field.resolution")} value={resolution} maxLength={4000} onChange={(e) => setResolution(e.target.value)} />
                  )}
                  <div className="flex flex-wrap gap-2">
                    {statuses.map((s) => (
                      <button key={s} disabled={changeStatus.isPending} onClick={() => changeStatus.mutate(s)} className="px-3 py-2 rounded-lg bg-primary/10 text-primary text-xs font-medium hover:bg-primary/20 disabled:opacity-50">
                        → {t(statusKey(s))}
                      </button>
                    ))}
                    <button disabled={!note.trim() || comment.isPending} onClick={() => comment.mutate()} className="px-3 py-2 rounded-lg bg-secondary text-xs disabled:opacity-50">{t("reports.comment")}</button>
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">{t("reports.history")}</p>
                <ol className="space-y-2 border-l border-border pl-4">
                  {q.data.history.map((h) => (
                    <li key={h.id} className="text-xs">
                      <span className="font-medium">{h.changedByName}</span> · {h.action}
                      {h.toStatus && <> → {t(statusKey(h.toStatus))}</>}
                      <span className="text-muted-foreground"> · {timeAgo(h.createdAt, language)}</span>
                      {h.note && <p className="text-muted-foreground mt-0.5 whitespace-pre-wrap">{h.note}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </DataState>
      </DialogContent>
    </Dialog>
  );
};

// ───────────────────────── List ─────────────────────────
export const ReportsPanel = ({ title = "admin.reports", allowCreate = true }: { title?: TranslationKey; allowCreate?: boolean }) => {
  const { t, language } = useLanguage();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [priority, setPriority] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  useEffect(() => { const h = setTimeout(() => { setDebounced(search); setPage(1); }, 350); return () => clearTimeout(h); }, [search]);

  const q = useQuery({
    queryKey: ["reports", "list", page, status, type, priority, debounced],
    queryFn: () => api.get<PagedResult<ReportDto>>(`/api/reports${qs({ page, pageSize: 10, status, type, priority, search: debounced })}`),
    placeholderData: (p) => p,
  });

  const sel = "bg-secondary/50 border border-border rounded-lg px-3 py-2 text-xs";
  return (
    <div className="glass-card p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <h3 className="font-display font-semibold">{t(title)}</h3>
        <div className="flex flex-wrap gap-2 items-center">
          <select className={sel} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label={t("field.status")}>
            <option value="">{t("field.status")}: {t("common.all")}</option>
            {REPORT_STATUSES.map((s) => <option key={s} value={s}>{t(statusKey(s))}</option>)}
          </select>
          <select className={sel} value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label={t("field.type")}>
            <option value="">{t("field.type")}: {t("common.all")}</option>
            {REPORT_TYPES.map((s) => <option key={s} value={s}>{t(typeKey(s))}</option>)}
          </select>
          <select className={sel} value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }} aria-label={t("field.priority")}>
            <option value="">{t("field.priority")}: {t("common.all")}</option>
            {PRIORITIES.map((s) => <option key={s} value={s}>{t(prioKey(s))}</option>)}
          </select>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input className="bg-secondary/50 border border-border rounded-lg pl-9 pr-3 py-2 text-xs w-40" placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {allowCreate && (
            <button onClick={() => setCreating(true)} className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium">
              <Plus className="w-4 h-4" /> {t("reports.new")}
            </button>
          )}
        </div>
      </div>
      <DataState isLoading={q.isLoading} error={q.error} isEmpty={q.data?.items.length === 0} onRetry={() => q.refetch()}>
        <div className="space-y-3">
          {q.data?.items.map((r) => (
            <button key={r.id} onClick={() => setOpenId(r.id)} className="w-full flex items-center justify-between p-4 rounded-lg bg-secondary/50 hover:bg-secondary text-left gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AlertTriangle className={`w-4 h-4 shrink-0 ${r.priority === "Critical" || r.priority === "High" ? "text-destructive" : r.priority === "Medium" ? "text-warning" : "text-muted-foreground"}`} />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{r.title}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {t(typeKey(r.type))} · {r.createdByName} · {timeAgo(r.createdAt, language)}{r.busPlateNumber || r.truckPlateNumber ? ` · ${r.busPlateNumber ?? r.truckPlateNumber}` : ""}
                    {r.attachmentCount > 0 && ` · 📎${r.attachmentCount}`}
                  </p>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <Badge variant={statusVariant(r.priority)}>{t(prioKey(r.priority))}</Badge>
                <Badge variant={statusVariant(r.status)}>{t(statusKey(r.status))}</Badge>
              </div>
            </button>
          ))}
        </div>
        {q.data && <Pager page={q.data.page} totalPages={q.data.totalPages} onPage={setPage} />}
      </DataState>
      {openId !== null && <ReportDetail id={openId} onClose={() => setOpenId(null)} />}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{t("reports.new")}</DialogTitle></DialogHeader>
          <ReportForm compact onDone={() => setCreating(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
};

export const ReportStats = () => {
  const { t } = useLanguage();
  const q = useQuery({ queryKey: ["reports", "stats"], queryFn: () => api.get<ReportStatsDto>("/api/reports/stats") });
  return (
    <div className="glass-card p-5">
      <h3 className="font-display font-semibold mb-4">{t("reports.stats")}</h3>
      <DataState isLoading={q.isLoading} error={q.error} onRetry={() => q.refetch()}>
        {q.data && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              {([["common.total", q.data.total], ["reportStatus.Open", q.data.open], ["reportStatus.InProgress", q.data.inProgress], ["reportStatus.Resolved", q.data.resolved], ["reports.avgResolution", q.data.averageResolutionHours ?? "—"]] as [TranslationKey, number | string][]).map(([k, v]) => (
                <div key={k} className="p-3 rounded-lg bg-secondary/50"><p className="text-xl font-display font-bold">{v}</p><p className="text-xs text-muted-foreground">{t(k)}</p></div>
              ))}
            </div>
            <div className="space-y-2">
              {Object.entries(q.data.byType).map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 text-xs">
                  <span className="w-36 shrink-0">{t(typeKey(k as ReportType))}</span>
                  <div className="flex-1 h-2 rounded bg-secondary overflow-hidden"><div className="h-full bg-primary" style={{ width: `${(v / Math.max(1, q.data!.total)) * 100}%` }} /></div>
                  <span className="w-6 text-right">{v}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </DataState>
    </div>
  );
};
