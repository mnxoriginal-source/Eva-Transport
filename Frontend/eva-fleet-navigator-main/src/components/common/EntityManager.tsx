import { ReactNode, Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search, Trash2, MapPin, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription } from "@/components/ui/alert-dialog";
import { useLanguage, TranslationKey } from "@/contexts/LanguageContext";
import { api, ApiError, errorMessage, qs } from "@/lib/api";
import type { GeocodeResultDto, PagedResult } from "@/lib/types";
import DataState, { Pager, inputClass } from "./DataState";
import PasswordField from "./PasswordField";
import { passwordOk } from "@/lib/password";

const PickOnMap = lazy(() => import("./PickOnMap"));

export type FormValues = Record<string, unknown>;
export interface Option { value: string; label: string; /** Extra data for `onPick` (e.g. a vehicle's assigned driver). */ meta?: Record<string, unknown> }

export interface FieldDef {
  key: string;
  label: TranslationKey;
  /** "password" also stores the confirmation under `${key}Confirm`. */
  type: "text" | "email" | "tel" | "number" | "textarea" | "checkbox" | "datetime" | "select" | "multiselect" | "password";
  required?: boolean;
  /** Dynamic "required" (overrides `required`). */
  requiredWhen?: (form: FormValues, editing: boolean) => boolean;
  min?: number;
  max?: number;
  step?: number;
  maxLength?: number;
  help?: TranslationKey;
  /** Static options or options loaded from the API (may depend on other form values). */
  options?: Option[] | ((form: FormValues, search: string) => { key: unknown[]; load: () => Promise<Option[]> } | null);
  /** Select/multiselect with API options: adds a search box; the options function gets the typed text (for `search=`). */
  searchable?: boolean;
  showWhen?: (form: FormValues) => boolean;
  /** Select/multiselect: shown but unusable until this returns null (e.g. "Choose the company first"). */
  blockedWhen?: (form: FormValues) => TranslationKey | null;
  /** Select/multiselect: text when the list loaded but is empty (default "Nothing to choose yet"). */
  emptyText?: TranslationKey | ((form: FormValues) => TranslationKey);
  /** Select: called when the user picks an option (or clears it), to fill other fields. */
  onPick?: (option: Option | null, setValue: (k: string, v: unknown) => void, form: FormValues) => void;
  disabledWhen?: (form: FormValues, editing: boolean) => boolean;
  /** Adds an address search that fills this text field and the given latitude/longitude fields. */
  geocode?: { lat: string; lng: string };
  /** With `geocode`: also offer "pick on map" (click / drag a pin). */
  mapPick?: boolean;
}

/** Ask before retrying when the API answers with this ProblemDetails code (e.g. a vehicle that is already assigned). */
export interface ConflictConfirm { code: string; flag: string; title: TranslationKey; confirm: TranslationKey }

export interface ColumnDef<T> { label: TranslationKey; render: (row: T) => ReactNode; className?: string }
export interface FilterDef { key: string; label: TranslationKey; options: Option[] }

interface Props<T extends { id: number | string }> {
  title: TranslationKey;
  endpoint: string;
  queryKey: string;
  columns: ColumnDef<T>[];
  fields: FieldDef[];
  emptyForm: () => FormValues;
  toForm: (row: T) => FormValues;
  fromForm: (form: FormValues) => unknown;
  canCreate?: boolean;
  canEdit?: (row: T) => boolean;
  canDelete?: (row: T) => boolean;
  filters?: FilterDef[];
  extraActions?: (row: T, refresh: () => void) => ReactNode;
  createLabel?: TranslationKey;
  /** Called after a successful create with the saved row and the submitted form values. */
  onCreated?: (row: T, form: FormValues) => void;
  confirmConflict?: ConflictConfirm;
  /** Explains what a delete removes (default: generic text). */
  deleteDescription?: (row: T) => ReactNode;
  /** Loads the full record before editing (list rows may be partial). */
  fetchDetail?: (row: T) => Promise<T>;
  pageSize?: number;
}

/** Search an address with the backend geocoding proxy (OpenStreetMap Nominatim). */
const GeoSearch = ({ onPick }: { onPick: (r: GeocodeResultDto) => void }) => {
  const { t } = useLanguage();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<GeocodeResultDto[]>([]);
  const run = async () => {
    if (q.trim().length < 3) return;
    setBusy(true);
    try {
      setResults(await api.get<GeocodeResultDto[]>(`/api/geocoding/search${qs({ q })}`));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-2 space-y-2">
      <div className="flex gap-2">
        <input className={inputClass} placeholder={t("geo.search")} value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); run(); } }} />
        <button type="button" onClick={run} className="px-3 rounded-xl bg-secondary hover:bg-secondary/80" aria-label={t("geo.search")}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
        </button>
      </div>
      {results.length > 0 && (
        <div className="max-h-40 overflow-y-auto rounded-xl border border-border divide-y divide-border">
          {results.map((r, i) => (
            <button type="button" key={i} onClick={() => { onPick(r); setResults([]); }} className="w-full text-start text-xs p-2 hover:bg-secondary/60">
              {r.displayName}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const FieldInput = ({ field, form, setValue, editing, error }: { field: FieldDef; form: FormValues; setValue: (k: string, v: unknown) => void; editing: boolean; error?: string }) => {
  const { t } = useLanguage();
  const id = `f-${field.key}`;
  const blocked = field.blockedWhen?.(form) ?? null;
  const [search, setSearch] = useState("");
  const [searched, setSearched] = useState("");
  useEffect(() => { const h = setTimeout(() => setSearched(search.trim()), 300); return () => clearTimeout(h); }, [search]);
  const dynamic = typeof field.options === "function" && !blocked ? field.options(form, field.searchable ? searched : "") : null;
  const optionsQuery = useQuery({
    queryKey: ["options", field.key, ...(dynamic?.key ?? [])],
    queryFn: () => dynamic!.load(),
    enabled: !!dynamic,
    staleTime: 30_000,
    retry: 1,
  });
  const value = form[field.key];
  const loadedOptions: Option[] = Array.isArray(field.options) ? field.options : optionsQuery.data ?? [];
  // Labels of values seen so far (and of the record being edited: form.__labels[field]), so a chosen value stays
  // visible even when the current search does not return it.
  const known = useRef(new Map<string, string>(Object.entries(((form.__labels as Record<string, Record<string, string>> | undefined)?.[field.key]) ?? {})));
  loadedOptions.forEach((o) => known.current.set(o.value, o.label));
  const chosen = (Array.isArray(value) ? value.map(String) : value === null || value === undefined || value === "" ? [] : [String(value)]);
  const missingChosen = chosen.filter((v) => !loadedOptions.some((o) => o.value === v)).map((v) => ({ value: v, label: known.current.get(v) ?? `#${v}` }));
  const options: Option[] = field.searchable ? [...missingChosen, ...loadedOptions] : loadedOptions;
  const disabled = !!blocked || (field.disabledWhen?.(form, editing) ?? false);
  // State of a loaded list: blocked by another field, loading, failed, or empty.
  const loadFailed = !!dynamic && optionsQuery.isError;
  const loaded = Array.isArray(field.options) || (!!dynamic && optionsQuery.isSuccess);
  const empty = loaded && options.length === 0 && !searched;
  const emptyText: TranslationKey = (typeof field.emptyText === "function" ? field.emptyText(form) : field.emptyText) ?? "select.empty";
  const listState: ReactNode = blocked
    ? <p className="text-xs text-muted-foreground mt-1" data-testid={`${id}-blocked`}>{t(blocked)}</p>
    : loadFailed
      ? <p className="text-xs text-destructive mt-1 flex items-center gap-2" role="alert">
          {t("select.loadFailed")} –
          <button type="button" onClick={() => optionsQuery.refetch()} className="underline font-medium hover:no-underline">{t("common.retry")}</button>
        </p>
      : empty ? <p className="text-xs text-muted-foreground mt-1">{t(emptyText)}</p> : null;
  const [showMap, setShowMap] = useState(false);
  const required = field.requiredWhen ? field.requiredWhen(form, editing) : field.required;

  const searchBox = field.searchable && (field.type === "select" || field.type === "multiselect") && !blocked ? (
    <div className="relative mb-1.5">
      <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <input type="search" className={`${inputClass} ps-8 py-1.5 text-xs`} placeholder={t("select.typeToSearch")} aria-label={`${t(field.label)} – ${t("common.search")}`}
        value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
      {searched && loaded && loadedOptions.length === 0 && <p className="text-[11px] text-muted-foreground mt-1">{t("select.noMatch")}</p>}
    </div>
  ) : null;

  let control: ReactNode;
  switch (field.type) {
    case "password":
      control = <PasswordField id={id} value={(value as string) ?? ""} confirm={(form[`${field.key}Confirm`] as string) ?? ""} disabled={disabled}
        onChange={(pw, confirm) => { setValue(field.key, pw); setValue(`${field.key}Confirm`, confirm); }} />;
      break;
    case "textarea":
      control = <textarea id={id} className={`${inputClass} min-h-[90px]`} value={(value as string) ?? ""} maxLength={field.maxLength} required={field.required} disabled={disabled} onChange={(e) => setValue(field.key, e.target.value)} />;
      break;
    case "checkbox":
      control = (
        <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
          <input id={id} type="checkbox" className="accent-[hsl(var(--primary))] w-4 h-4" checked={!!value} disabled={disabled} onChange={(e) => setValue(field.key, e.target.checked)} />
          {t(field.label)}
        </label>
      );
      break;
    case "select":
      control = (
        <select id={id} className={inputClass} value={value === null || value === undefined ? "" : String(value)} required={field.required} disabled={disabled}
          onChange={(e) => {
            const v = e.target.value === "" ? null : e.target.value;
            setValue(field.key, v);
            field.onPick?.(options.find((o) => o.value === v) ?? null, setValue, form);
          }}>
          <option value="">{blocked ? t(blocked) : optionsQuery.isLoading ? t("common.loading") : loadFailed ? t("select.loadFailed") : empty ? t(emptyText) : "—"}</option>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
      break;
    case "multiselect": {
      const selected = new Set(((value as string[]) ?? []).map(String));
      control = (
        <div className="max-h-44 overflow-y-auto rounded-xl border border-border p-2 space-y-1 bg-secondary/30">
          {optionsQuery.isLoading && <p className="text-xs text-muted-foreground p-1">{t("common.loading")}</p>}
          {!blocked && !loadFailed && !empty && !optionsQuery.isLoading && options.length === 0 && <p className="text-xs text-muted-foreground p-1">—</p>}
          {options.map((o) => (
            <label key={o.value} className="flex items-center gap-2 text-sm px-2 py-1 rounded-lg hover:bg-secondary/60 cursor-pointer">
              <input type="checkbox" className="w-4 h-4" checked={selected.has(o.value)} disabled={disabled}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(o.value); else next.delete(o.value);
                  // keep the original order of selection for pickup ordering
                  const ordered = [...((value as string[]) ?? []).map(String).filter((v) => next.has(v)), ...[...next].filter((v) => !selected.has(v))];
                  setValue(field.key, ordered);
                }} />
              {o.label}
            </label>
          ))}
        </div>
      );
      break;
    }
    default:
      control = (
        <input id={id} className={inputClass}
          type={field.type === "datetime" ? "datetime-local" : field.type}
          value={value === null || value === undefined ? "" : String(value)}
          required={field.required} min={field.min} max={field.max} step={field.step ?? (field.type === "number" ? "any" : undefined)}
          maxLength={field.maxLength} disabled={disabled}
          onChange={(e) => setValue(field.key, field.type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)} />
      );
  }

  return (
    <div>
      {field.type !== "checkbox" && (
        <label htmlFor={id} className="block text-xs tracking-[0.12em] uppercase text-muted-foreground mb-1.5">
          {t(field.label)}{required && " *"}
        </label>
      )}
      {searchBox}
      {control}
      {(field.type === "select" || field.type === "multiselect") && listState}
      {field.geocode && !disabled && (
        <GeoSearch onPick={(r) => { setValue(field.key, r.displayName.slice(0, 200)); setValue(field.geocode!.lat, Number(r.latitude.toFixed(6))); setValue(field.geocode!.lng, Number(r.longitude.toFixed(6))); }} />
      )}
      {field.geocode && field.mapPick && !disabled && (
        <div className="mt-2">
          <button type="button" onClick={() => setShowMap((m) => !m)} className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" /> {showMap ? t("geo.hideMap") : t("geo.pickOnMap")}
          </button>
          {showMap && (
            <div className="mt-2">
              <Suspense fallback={<p className="text-xs text-muted-foreground">{t("common.loading")}</p>}>
                <PickOnMap lat={(form[field.geocode.lat] as number | null) ?? null} lng={(form[field.geocode.lng] as number | null) ?? null}
                  onPick={(lat, lng) => { setValue(field.geocode!.lat, lat); setValue(field.geocode!.lng, lng); }} />
              </Suspense>
              <p className="text-[11px] text-muted-foreground mt-1">{t("geo.pickHint")}</p>
            </div>
          )}
        </div>
      )}
      {field.help && <p className="text-[11px] text-muted-foreground mt-1">{t(field.help)}</p>}
      {error && <p className="text-xs text-destructive mt-1">{error}</p>}
    </div>
  );
};

function EntityManager<T extends { id: number | string }>(props: Props<T>) {
  const { t } = useLanguage();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<T | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormValues>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [toDelete, setToDelete] = useState<T | null>(null);
  const [conflict, setConflict] = useState<{ message: string; body: Record<string, unknown> } | null>(null);
  const submitted = useRef<FormValues>({});
  const pageSize = props.pageSize ?? 10;

  useEffect(() => {
    const h = setTimeout(() => { setDebounced(search); setPage(1); }, 350);
    return () => clearTimeout(h);
  }, [search]);

  const query = useQuery({
    queryKey: [props.queryKey, page, debounced, filters],
    queryFn: () => api.get<PagedResult<T>>(`${props.endpoint}${qs({ page, pageSize, search: debounced, ...filters })}`),
    placeholderData: (prev) => prev,
  });

  const refresh = () => qc.invalidateQueries({ queryKey: [props.queryKey] });

  const save = useMutation({
    mutationFn: (body: unknown) => (editing ? api.put<T>(`${props.endpoint}/${editing.id}`, body) : api.post<T>(props.endpoint, body)),
    onSuccess: (row) => {
      toast.success(t("common.saved"));
      setOpen(false);
      refresh();
      qc.invalidateQueries({ queryKey: ["options"] });
      // Lists that show assignments (vehicles ↔ drivers, accounts) change together.
      ["users", "employees", "buses", "trucks", "bus-drivers", "truck-drivers"].forEach((k) => k !== props.queryKey && qc.invalidateQueries({ queryKey: [k] }));
      if (!editing) props.onCreated?.(row, submitted.current);
    },
    onError: (e, body) => {
      if (e instanceof ApiError && props.confirmConflict && e.code === props.confirmConflict.code) {
        setConflict({ message: e.message, body: body as Record<string, unknown> });
        return;
      }
      if (e instanceof ApiError && e.fieldErrors) {
        const map: Record<string, string> = {};
        Object.entries(e.fieldErrors).forEach(([k, v]) => (map[k.charAt(0).toLowerCase() + k.slice(1)] = v[0]));
        setFieldErrors(map);
      }
      toast.error(errorMessage(e));
    },
  });

  const remove = useMutation({
    mutationFn: (row: T) => api.del(`${props.endpoint}/${row.id}`),
    onSuccess: () => { toast.success(t("common.deleted")); refresh(); qc.invalidateQueries({ queryKey: ["options"] }); },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setToDelete(null),
  });

  const openCreate = () => { setEditing(null); setForm(props.emptyForm()); setFieldErrors({}); setOpen(true); };
  const openEdit = async (row: T) => {
    let full = row;
    if (props.fetchDetail) {
      try { full = await props.fetchDetail(row); } catch (e) { toast.error(errorMessage(e)); return; }
    }
    setEditing(full); setForm(props.toForm(full)); setFieldErrors({}); setOpen(true);
  };
  const setValue = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  const visibleFields = useMemo(() => props.fields.filter((f) => f.showWhen?.(form) ?? true), [props.fields, form]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    visibleFields.forEach((f) => {
      const v = form[f.key];
      const required = f.requiredWhen ? f.requiredWhen(form, !!editing) : f.required;
      if (required && (v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0 && f.type !== "multiselect"))) errs[f.key] = t("common.required");
      else if (f.type === "password" && v) {
        if (!passwordOk(String(v))) errs[f.key] = t("auth.passwordRules");
        else if (v !== form[`${f.key}Confirm`]) errs[f.key] = t("auth.passwordMismatch");
      }
    });
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;
    submitted.current = form;
    save.mutate(props.fromForm(form));
  };

  const data = query.data;
  return (
    <div className="glass-card p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <h3 className="font-display font-semibold">{t(props.title)}</h3>
        <div className="flex flex-wrap items-center gap-2">
          {props.filters?.map((f) => (
            <select key={f.key} aria-label={t(f.label)} className="bg-secondary/50 border border-border rounded-lg px-3 py-2 text-xs"
              value={filters[f.key] ?? ""} onChange={(e) => { setFilters((s) => ({ ...s, [f.key]: e.target.value })); setPage(1); }}>
              <option value="">{t(f.label)}: {t("common.all")}</option>
              {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ))}
          <div className="relative">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input className="bg-secondary/50 border border-border rounded-lg ps-9 pe-3 py-2 text-xs w-44" placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {props.canCreate !== false && (
            <button onClick={openCreate} className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity">
              <Plus className="w-4 h-4" /> {t(props.createLabel ?? "common.add")}
            </button>
          )}
        </div>
      </div>

      <DataState isLoading={query.isLoading} error={query.error} isEmpty={data?.items.length === 0} onRetry={() => query.refetch()}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-start text-xs uppercase tracking-wider text-muted-foreground border-b border-border">
                {props.columns.map((c, i) => <th key={i} className={`py-2 pe-4 font-medium ${c.className ?? ""}`}>{t(c.label)}</th>)}
                <th className="py-2 text-end font-medium">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((row) => (
                <tr key={row.id} className="border-b border-border/40 hover:bg-secondary/30">
                  {props.columns.map((c, i) => <td key={i} className={`py-3 pe-4 align-top ${c.className ?? ""}`}>{c.render(row)}</td>)}
                  <td className="py-3 text-end whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {props.extraActions?.(row, refresh)}
                      {(props.canEdit?.(row) ?? true) && (
                        <button onClick={() => openEdit(row)} className="p-2 rounded-lg hover:bg-secondary" title={t("common.edit")} aria-label={t("common.edit")}>
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      {(props.canDelete?.(row) ?? true) && (
                        <button onClick={() => setToDelete(row)} className="p-2 rounded-lg hover:bg-destructive/10 text-destructive" title={t("common.delete")} aria-label={t("common.delete")}>
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data && <Pager page={data.page} totalPages={data.totalPages} onPage={setPage} />}
      </DataState>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? t("common.edit") : t(props.createLabel ?? "common.create")} · {t(props.title)}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4" noValidate>
            {visibleFields.map((f) => <FieldInput key={f.key} field={f} form={form} setValue={setValue} editing={!!editing} error={fieldErrors[f.key]} />)}
            <DialogFooter className="gap-2">
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg border border-border text-sm">{t("common.cancel")}</button>
              <button type="submit" disabled={save.isPending} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60 inline-flex items-center gap-2">
                {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} {t("common.save")}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("common.delete")}</AlertDialogTitle>
            <AlertDialogDescription>{toDelete && props.deleteDescription ? props.deleteDescription(toDelete) : t("common.confirmDelete")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => toDelete && remove.mutate(toDelete)} className="bg-destructive text-destructive-foreground">{t("common.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!conflict} onOpenChange={(o) => !o && setConflict(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{props.confirmConflict && t(props.confirmConflict.title)}</AlertDialogTitle>
            <AlertDialogDescription>{conflict?.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (conflict && props.confirmConflict) save.mutate({ ...conflict.body, [props.confirmConflict.flag]: true }); setConflict(null); }}>
              {props.confirmConflict && t(props.confirmConflict.confirm)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default EntityManager;
