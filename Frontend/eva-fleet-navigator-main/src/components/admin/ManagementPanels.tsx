import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, Power, PowerOff, UserPlus } from "lucide-react";
import EntityManager, { ConflictConfirm, FieldDef, FormValues, Option } from "@/components/common/EntityManager";
import { loadOptions } from "@/lib/options";
import { CreateLoginDialog, Credentials, CredentialsDialog, ResetPasswordDialog } from "@/components/admin/AccountDialogs";
import { Badge } from "@/components/common/DataState";
import { statusVariant } from "@/lib/status";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage, TranslationKey } from "@/contexts/LanguageContext";
import { api, errorMessage, qs } from "@/lib/api";
import { formatDateTime, fromLocalInput, timeAgo, toLocalInput } from "@/lib/format";
import {
  API_ROLES, MAINTENANCE_STATUSES, PRIORITIES, TRIP_STATUSES,
  type AccountDto, type BusTripDto, type CompanyDto, type DriverDto, type EmployeeDto, type MaintenanceDto, type TripStatus,
  type TruckTripDto, type UserDto, type VehicleDto,
} from "@/lib/types";

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

/** For fields that list a company's records: usable only once a company is chosen. */
const needsCompany = (company: unknown) => (company ? null : "select.chooseCompanyFirst" as TranslationKey);

const companyOptions = () => ({ key: ["companies"], load: () => loadOptions<CompanyDto>("/api/companies?pageSize=100&sortBy=name", (c) => ({ value: String(c.id), label: c.name })) });

const Tabs = <K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: TranslationKey }[]; value: K; onChange: (k: K) => void }) => {
  const { t } = useLanguage();
  return (
    <div className="flex gap-2 mb-4">
      {tabs.map((tab) => (
        <button key={tab.key} onClick={() => onChange(tab.key)}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${value === tab.key ? "bg-primary text-primary-foreground" : "bg-secondary/50 hover:bg-secondary"}`}>
          {t(tab.label)}
        </button>
      ))}
    </div>
  );
};

// ───────────────────────── Companies ─────────────────────────
export const CompaniesPanel = () => {
  const { t } = useLanguage();
  const fields: FieldDef[] = [
    { key: "name", label: "field.name", type: "text", required: true, maxLength: 100 },
    { key: "address", label: "field.address", type: "text", required: true, maxLength: 200 },
    { key: "phone", label: "field.phone", type: "tel", required: true, maxLength: 20 },
    { key: "email", label: "field.email", type: "email", maxLength: 256 },
    { key: "isActive", label: "field.isActive", type: "checkbox" },
  ];
  return (
    <EntityManager<CompanyDto>
      title="nav.companies" endpoint="/api/companies" queryKey="companies" fields={fields}
      emptyForm={() => ({ isActive: true })}
      toForm={(c) => ({ ...c })}
      fromForm={(f) => ({ name: f.name, address: f.address, phone: f.phone, email: str(f.email), isActive: !!f.isActive })}
      filters={[{ key: "isActive", label: "field.status", options: [{ value: "true", label: t("common.active") }, { value: "false", label: t("common.inactive") }] }]}
      columns={[
        { label: "field.name", render: (c) => <div><p className="font-medium">{c.name}</p><p className="text-xs text-muted-foreground">{c.address}</p></div> },
        { label: "field.phone", render: (c) => c.phone },
        { label: "field.counts", render: (c) => `${c.employeeCount} / ${c.busCount} / ${c.truckCount}` },
        { label: "field.status", render: (c) => <Badge variant={c.isActive ? "success" : "muted"}>{c.isActive ? t("common.active") : t("common.inactive")}</Badge> },
      ]}
    />
  );
};

// ───────────────────────── Accounts (shared) ─────────────────────────
const roleKey: Record<string, TranslationKey> = { Admin: "role.administrator", BusDriver: "role.bus", TruckDriver: "role.truck", Employee: "role.employee" };
const isDriverRole = (r: unknown) => r === "BusDriver" || r === "TruckDriver";

/**
 * The company's vehicles for the "assigned bus / truck" select, saying which ones another driver already has.
 * `selfDriverId` is the driver being edited (their own vehicle is not "taken").
 */
const vehicleOptions = (type: "bus" | "truck", companyId: unknown, selfDriverId: unknown, t: (k: TranslationKey) => string) => ({
  key: [type === "bus" ? "buses" : "trucks", "assign", companyId, selfDriverId],
  load: () => loadOptions<VehicleDto>(`/api/${type === "bus" ? "buses" : "trucks"}${qs({ companyId, pageSize: 100 })}`, (v) => {
    const others = v.drivers.filter((d) => String(d.id) !== String(selfDriverId ?? ""));
    const state = !v.isActive ? t("common.inactive") : others.length ? `${t("account.takenBy")} ${others.map((d) => d.name).join(", ")}` : t("account.free");
    return { value: String(v.id), label: `${v.plateNumber} · ${state}` };
  }),
});

const vehicleTaken: ConflictConfirm = { code: "vehicle_assigned", flag: "reassignVehicle", title: "account.vehicleTakenTitle", confirm: "account.moveVehicle" };
const driverTaken: ConflictConfirm = { code: "vehicle_assigned", flag: "reassignDriver", title: "account.driverTakenTitle", confirm: "account.moveDriver" };

const IconButton = ({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className="p-2 rounded-lg hover:bg-secondary" title={title} aria-label={title}>{children}</button>
);

const LoginBadge = ({ has, mustChange }: { has: boolean; mustChange?: boolean }) => {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-1 items-start">
      <Badge variant={has ? "success" : "muted"}>{has ? t("account.hasLogin") : t("account.noLogin")}</Badge>
      {mustChange && <Badge variant="warning">{t("account.mustChange")}</Badge>}
    </div>
  );
};

// ───────────────────────── Users ─────────────────────────
type AccountRow = UserDto & Partial<AccountDto>;

export const UsersPanel = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [created, setCreated] = useState<Credentials | null>(null);
  const [resetFor, setResetFor] = useState<AccountRow | null>(null);
  const action = useMutation({
    mutationFn: ({ id, op }: { id: string; op: "activate" | "deactivate" }) => api.post<AccountDto>(`/api/users/${id}/${op}`),
    onSuccess: () => { toast.success(t("common.saved")); ["users", "employees", "bus-drivers", "truck-drivers"].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const roleLabel = (r: string) => t(roleKey[r] ?? "common.unknown");
  const editing = (f: FormValues) => !!f.__editing;
  const vehicleType = (f: FormValues) => (f.role === "TruckDriver" ? "truck" : "bus");

  const fields: FieldDef[] = [
    { key: "role", label: "field.role", type: "select", required: true, options: API_ROLES.map((r) => ({ value: r, label: roleLabel(r) })), disabledWhen: (_, e) => e, help: "account.roleFirst" },
    { key: "companyId", label: "field.company", type: "select", options: companyOptions, emptyText: "select.noCompanies", showWhen: (f) => !!f.role, requiredWhen: (f) => f.role !== "Admin",
      disabledWhen: (f, e) => e && f.role !== "Admin" },
    { key: "fullName", label: "field.fullName", type: "text", required: true, maxLength: 150 },
    { key: "phoneNumber", label: "field.phone", type: "tel", maxLength: 20, requiredWhen: (f) => f.role !== "Admin" },
    { key: "email", label: "field.emailLogin", type: "email", required: true, maxLength: 256 },
    { key: "password", label: "login.password", type: "password", required: true, showWhen: (f) => !editing(f) },
    // Employee
    { key: "department", label: "field.department", type: "text", maxLength: 100, showWhen: (f) => f.role === "Employee" },
    { key: "pickupLocation", label: "field.pickupLocation", type: "text", maxLength: 300, showWhen: (f) => f.role === "Employee", requiredWhen: (f) => f.role === "Employee",
      geocode: { lat: "pickupLatitude", lng: "pickupLongitude" }, mapPick: true },
    { key: "pickupLatitude", label: "field.latitude", type: "number", min: -90, max: 90, showWhen: (f) => f.role === "Employee" },
    { key: "pickupLongitude", label: "field.longitude", type: "number", min: -180, max: 180, showWhen: (f) => f.role === "Employee" },
    // Drivers
    { key: "licenseType", label: "field.licenseType", type: "text", maxLength: 50, showWhen: (f) => isDriverRole(f.role), requiredWhen: (f) => isDriverRole(f.role) },
    { key: "licenseNumber", label: "field.license", type: "text", maxLength: 100, showWhen: (f) => isDriverRole(f.role), requiredWhen: (f) => isDriverRole(f.role) },
    { key: "vehicleId", label: "field.assignedVehicle", type: "select", showWhen: (f) => isDriverRole(f.role), blockedWhen: (f) => needsCompany(f.companyId), help: "account.oneVehicle",
      emptyText: (f) => (f.role === "BusDriver" ? "select.noBuses" : "select.noTrucks"),
      options: (f) => vehicleOptions(vehicleType(f), f.companyId, f.busDriverId ?? f.truckDriverId, t) },
    { key: "isActive", label: "field.isActive", type: "checkbox", showWhen: (f) => f.role !== "Admin" || editing(f) },
  ];
  const fromForm = (f: FormValues) => ({
    role: f.role, fullName: f.fullName, email: f.email, password: editing(f) ? null : f.password, phoneNumber: str(f.phoneNumber),
    companyId: num(f.companyId), isActive: f.isActive !== false,
    department: f.role === "Employee" ? str(f.department) : null,
    pickupLocation: f.role === "Employee" ? str(f.pickupLocation) : null,
    pickupLatitude: f.role === "Employee" ? num(f.pickupLatitude) : null,
    pickupLongitude: f.role === "Employee" ? num(f.pickupLongitude) : null,
    licenseType: isDriverRole(f.role) ? str(f.licenseType) : null,
    licenseNumber: isDriverRole(f.role) ? str(f.licenseNumber) : null,
    vehicleId: isDriverRole(f.role) ? num(f.vehicleId) : null,
    reassignVehicle: false,
  });
  return (
    <>
      <EntityManager<AccountRow>
        title="admin.users" endpoint="/api/users" queryKey="users" fields={fields} createLabel="account.create"
        emptyForm={() => ({ role: "Employee", isActive: true })}
        fetchDetail={(row) => api.get<AccountDto>(`/api/users/${row.id}`)}
        toForm={(a) => ({ ...a, __editing: true, companyId: a.companyId?.toString() ?? null, vehicleId: a.vehicleId?.toString() ?? null })}
        fromForm={fromForm}
        confirmConflict={vehicleTaken}
        onCreated={(a, f) => setCreated({ name: a.fullName, email: a.email, password: String(f.password ?? ""), mustChange: a.role !== "Admin" })}
        canEdit={(u) => u.role !== "Supervisor"}
        canDelete={(u) => u.id !== user?.id}
        deleteDescription={(u) => (u.role === "Admin" ? t("account.deleteAdmin") : t("account.deleteWithLogin")).replace("{name}", u.fullName)}
        filters={[
          { key: "role", label: "field.role", options: API_ROLES.map((r) => ({ value: r, label: roleLabel(r) })) },
          { key: "isActive", label: "field.status", options: [{ value: "true", label: t("common.active") }, { value: "false", label: t("common.inactive") }] },
        ]}
        extraActions={(u) => (
          <>
            {u.role !== "Supervisor" && <IconButton title={t("account.resetPassword")} onClick={() => setResetFor(u)}><KeyRound className="w-4 h-4" /></IconButton>}
            {u.id !== user?.id && (
              <IconButton title={u.isActive ? t("users.deactivate") : t("users.activate")} onClick={() => action.mutate({ id: u.id, op: u.isActive ? "deactivate" : "activate" })}>
                {u.isActive ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
              </IconButton>
            )}
          </>
        )}
        columns={[
          { label: "field.name", render: (u) => (
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0"><span className="text-sm font-medium text-primary">{u.fullName[0]}</span></div>
              <div><p className="font-medium">{u.fullName}</p><p className="text-xs text-muted-foreground">{u.email}</p></div>
            </div>) },
          { label: "field.role", render: (u) => roleLabel(u.role) },
          { label: "field.company", render: (u) => u.companyName ?? "—" },
          { label: "field.lastLogin", render: (u) => <span className="text-xs">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : t("common.never")}</span> },
          { label: "field.status", render: (u) => (
            <div className="flex flex-col gap-1 items-start">
              <Badge variant={u.isActive ? "success" : "muted"}>{u.isActive ? t("common.active") : t("common.inactive")}</Badge>
              {u.mustChangePassword && <Badge variant="warning">{t("account.mustChange")}</Badge>}
            </div>) },
        ]}
      />
      <CredentialsDialog value={created} onClose={() => setCreated(null)} />
      <ResetPasswordDialog target={resetFor && { userId: resetFor.id, name: resetFor.fullName, email: resetFor.email, isAdmin: resetFor.role === "Admin" }} onClose={() => setResetFor(null)} />
    </>
  );
};

// ───────────────────────── Employees ─────────────────────────
export const EmployeesPanel = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [created, setCreated] = useState<Credentials | null>(null);
  const [loginFor, setLoginFor] = useState<EmployeeDto | null>(null);
  const [resetFor, setResetFor] = useState<EmployeeDto | null>(null);
  const fields: FieldDef[] = [
    ...(isAdmin ? [{ key: "companyId", label: "field.company", type: "select", required: true, options: companyOptions, emptyText: "select.noCompanies", disabledWhen: (f: FormValues, e: boolean) => e && !!f.hasAccount } as FieldDef] : []),
    { key: "name", label: "field.name", type: "text", required: true, maxLength: 100 },
    { key: "phone", label: "field.phone", type: "tel", required: true, maxLength: 20 },
    // New employees always get a login; older records without one keep an optional contact email until "Create login".
    { key: "email", label: "field.emailLogin", type: "email", maxLength: 256, requiredWhen: (f, e) => !e || !!f.hasAccount },
    { key: "password", label: "login.password", type: "password", required: true, showWhen: (f) => !f.__editing },
    { key: "department", label: "field.department", type: "text", maxLength: 100 },
    { key: "pickupLocation", label: "field.pickupLocation", type: "text", required: true, maxLength: 300, geocode: { lat: "pickupLatitude", lng: "pickupLongitude" }, mapPick: true },
    { key: "pickupLatitude", label: "field.latitude", type: "number", min: -90, max: 90 },
    { key: "pickupLongitude", label: "field.longitude", type: "number", min: -180, max: 180 },
    { key: "isActive", label: "field.isActive", type: "checkbox", help: "account.deactivateNote" },
  ];
  return (
    <>
      <EntityManager<EmployeeDto>
        title="nav.employees" endpoint="/api/employees" queryKey="employees" fields={fields} createLabel="account.addEmployee"
        canCreate={isAdmin} canEdit={() => isAdmin} canDelete={() => isAdmin}
        emptyForm={() => ({ isActive: true, companyId: user?.companyId?.toString() ?? null })}
        toForm={(e) => ({ ...e, __editing: true, companyId: String(e.companyId) })}
        fromForm={(f) => ({ name: f.name, phone: f.phone, email: str(f.email), password: f.__editing ? null : f.password, department: str(f.department), pickupLocation: f.pickupLocation,
          pickupLatitude: num(f.pickupLatitude), pickupLongitude: num(f.pickupLongitude), isActive: !!f.isActive, companyId: num(f.companyId) })}
        onCreated={(e, f) => setCreated({ name: e.name, email: e.email ?? String(f.email), password: String(f.password ?? ""), mustChange: true })}
        deleteDescription={(e) => (e.hasAccount ? t("account.deleteWithLogin") : t("account.deleteRecord")).replace("{name}", e.name)}
        filters={[{ key: "isActive", label: "field.status", options: [{ value: "true", label: t("common.active") }, { value: "false", label: t("common.inactive") }] }]}
        extraActions={(e) => isAdmin && (e.hasAccount && e.userId
          ? <IconButton title={t("account.resetPassword")} onClick={() => setResetFor(e)}><KeyRound className="w-4 h-4" /></IconButton>
          : <button onClick={() => setLoginFor(e)} className="px-2 py-1 rounded-lg text-xs bg-primary/10 text-primary hover:bg-primary/20 inline-flex items-center gap-1"><UserPlus className="w-3.5 h-3.5" /> {t("account.createLogin")}</button>)}
        columns={[
          { label: "field.name", render: (e) => <div><p className="font-medium">{e.name}</p><p className="text-xs text-muted-foreground">{e.phone}{e.email ? ` · ${e.email}` : ""}</p></div> },
          { label: "field.department", render: (e) => e.department ?? "—" },
          { label: "field.pickupLocation", render: (e) => <div><p>{e.pickupLocation}</p>{e.pickupLatitude === null && <p className="text-[11px] text-warning">{t("map.noGpsVehicle").split("–")[0]}</p>}</div> },
          ...(isAdmin ? [{ label: "field.company" as TranslationKey, render: (e: EmployeeDto) => e.companyName ?? "—" }] : []),
          { label: "field.account", render: (e) => <LoginBadge has={e.hasAccount} /> },
          { label: "field.status", render: (e) => <Badge variant={e.isActive ? "success" : "muted"}>{e.isActive ? t("common.active") : t("common.inactive")}</Badge> },
        ]}
      />
      <CredentialsDialog value={created} onClose={() => setCreated(null)} />
      <CreateLoginDialog target={loginFor && { name: loginFor.name, email: loginFor.email, endpoint: `/api/employees/${loginFor.id}/login` }} onClose={() => setLoginFor(null)} />
      <ResetPasswordDialog target={resetFor && resetFor.userId ? { userId: resetFor.userId, name: resetFor.name, email: resetFor.email ?? "", isAdmin: false } : null} onClose={() => setResetFor(null)} />
    </>
  );
};

// ───────────────────────── Fleet ─────────────────────────
const VehicleManager = ({ type }: { type: "bus" | "truck" }) => {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const driversPath = type === "bus" ? "/api/bus-drivers" : "/api/truck-drivers";
  const fields: FieldDef[] = [
    ...(isAdmin ? [{ key: "companyId", label: "field.company", type: "select", required: true, options: companyOptions, emptyText: "select.noCompanies", disabledWhen: (_: FormValues, editing: boolean) => editing } as FieldDef] : []),
    { key: "plateNumber", label: "field.plate", type: "text", required: true, maxLength: 20 },
    { key: "capacity", label: type === "bus" ? "field.capacitySeats" : "field.capacityKg", type: "number", required: true, min: 1, max: type === "bus" ? 200 : 100000, step: 1 },
    { key: "model", label: "field.model", type: "text", maxLength: 100 },
    { key: "driverId", label: "field.driver", type: "select", blockedWhen: (f) => needsCompany(f.companyId), emptyText: "select.noDrivers", help: "account.oneDriver",
      options: (f) => ({ key: [driversPath, "assign", f.companyId, f.id], load: () => loadOptions<DriverDto>(`${driversPath}${qs({ companyId: f.companyId, pageSize: 100 })}`, (d) => {
        const other = d.vehicles.filter((v) => String(v.id) !== String(f.id ?? ""));
        return { value: String(d.id), label: `${d.name} · ${other.length ? `${t("account.drives")} ${other.map((v) => v.plateNumber).join(", ")}` : t("account.free")}` };
      }) }) },
    { key: "isActive", label: "field.isActive", type: "checkbox" },
  ];
  return (
    <EntityManager<VehicleDto>
      title={type === "bus" ? "fleet.buses" : "fleet.trucks"} endpoint={type === "bus" ? "/api/buses" : "/api/trucks"} queryKey={type === "bus" ? "buses" : "trucks"} fields={fields}
      canCreate={isAdmin} canEdit={() => isAdmin} canDelete={() => isAdmin}
      emptyForm={() => ({ isActive: true, driverId: null, companyId: user?.companyId?.toString() ?? null })}
      toForm={(v) => ({ ...v, companyId: String(v.companyId), driverId: v.drivers[0] ? String(v.drivers[0].id) : null })}
      fromForm={(f) => ({ plateNumber: f.plateNumber, capacity: num(f.capacity), model: str(f.model), isActive: !!f.isActive, companyId: num(f.companyId),
        driverIds: f.driverId ? [Number(f.driverId)] : [], reassignDriver: false })}
      confirmConflict={driverTaken}
      columns={[
        { label: "field.plate", render: (v) => <div><p className="font-medium">{v.plateNumber}</p><p className="text-xs text-muted-foreground">{v.model ?? ""}{isAdmin && v.companyName ? ` · ${v.companyName}` : ""}</p></div> },
        { label: "field.capacity", render: (v) => v.capacity },
        { label: "field.driver", render: (v) => v.drivers.map((d) => d.name).join(", ") || "—" },
        { label: "field.lastGps", render: (v) => <span className="text-xs">{v.lastLocationAt ? timeAgo(v.lastLocationAt, language) : t("map.noGpsVehicle").split("–")[0]}</span> },
        { label: "field.status", render: (v) => (
          <div className="flex flex-col gap-1 items-start">
            <Badge variant={v.isActive ? "success" : "muted"}>{v.isActive ? t("common.active") : t("common.inactive")}</Badge>
            {v.currentTripStatus && <Badge variant={statusVariant(v.currentTripStatus)}>{t(`tripStatus.${v.currentTripStatus}` as TranslationKey)}</Badge>}
          </div>) },
      ]}
    />
  );
};

export const FleetPanel = () => {
  const [tab, setTab] = useState<"bus" | "truck">("bus");
  return (
    <div>
      <Tabs tabs={[{ key: "bus", label: "fleet.buses" }, { key: "truck", label: "fleet.trucks" }]} value={tab} onChange={(k) => setTab(k as "bus" | "truck")} />
      <VehicleManager key={tab} type={tab} />
    </div>
  );
};

// ───────────────────────── Drivers ─────────────────────────
const DriverManager = ({ type }: { type: "bus" | "truck" }) => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const path = type === "bus" ? "/api/bus-drivers" : "/api/truck-drivers";
  const [created, setCreated] = useState<Credentials | null>(null);
  const [loginFor, setLoginFor] = useState<DriverDto | null>(null);
  const [resetFor, setResetFor] = useState<DriverDto | null>(null);
  const fields: FieldDef[] = [
    ...(isAdmin ? [{ key: "companyId", label: "field.company", type: "select", required: true, options: companyOptions, emptyText: "select.noCompanies", disabledWhen: (_: FormValues, editing: boolean) => editing } as FieldDef] : []),
    { key: "name", label: "field.name", type: "text", required: true, maxLength: 100 },
    { key: "type", label: "field.licenseType", type: "text", required: true, maxLength: 50 },
    { key: "licenseNumber", label: "field.license", type: "text", required: true, maxLength: 100 },
    { key: "phone", label: "field.phone", type: "tel", required: true, maxLength: 20 },
    { key: "email", label: "field.emailLogin", type: "email", maxLength: 256, requiredWhen: (f, e) => !e || !!f.hasAccount },
    { key: "password", label: "login.password", type: "password", required: true, showWhen: (f) => !f.__editing },
    { key: "vehicleId", label: type === "bus" ? "field.assignedBus" : "field.assignedTruck", type: "select", blockedWhen: (f) => needsCompany(f.companyId), help: "account.oneVehicle",
      emptyText: type === "bus" ? "select.noBuses" : "select.noTrucks", options: (f) => vehicleOptions(type, f.companyId, f.id, t) },
    { key: "isActive", label: "field.isActive", type: "checkbox", help: "account.deactivateNote" },
  ];
  return (
    <>
      <EntityManager<DriverDto>
        title={type === "bus" ? "fleet.busDrivers" : "fleet.truckDrivers"} endpoint={path}
        queryKey={type === "bus" ? "bus-drivers" : "truck-drivers"} fields={fields} createLabel="account.addDriver"
        canCreate={isAdmin} canEdit={() => isAdmin} canDelete={() => isAdmin}
        emptyForm={() => ({ isActive: true, companyId: user?.companyId?.toString() ?? null })}
        toForm={(d) => ({ ...d, __editing: true, companyId: String(d.companyId), vehicleId: d.vehicles[0] ? String(d.vehicles[0].id) : null })}
        fromForm={(f) => ({ name: f.name, type: f.type, licenseNumber: f.licenseNumber, phone: f.phone, email: str(f.email), password: f.__editing ? null : f.password,
          isActive: !!f.isActive, companyId: num(f.companyId), vehicleId: num(f.vehicleId), reassignVehicle: false })}
        confirmConflict={vehicleTaken}
        onCreated={(d, f) => setCreated({ name: d.name, email: d.email ?? String(f.email), password: String(f.password ?? ""), mustChange: true })}
        deleteDescription={(d) => (d.hasAccount ? t("account.deleteWithLogin") : t("account.deleteRecord")).replace("{name}", d.name)}
        extraActions={(d) => isAdmin && (d.hasAccount && d.userId
          ? <IconButton title={t("account.resetPassword")} onClick={() => setResetFor(d)}><KeyRound className="w-4 h-4" /></IconButton>
          : <button onClick={() => setLoginFor(d)} className="px-2 py-1 rounded-lg text-xs bg-primary/10 text-primary hover:bg-primary/20 inline-flex items-center gap-1"><UserPlus className="w-3.5 h-3.5" /> {t("account.createLogin")}</button>)}
        columns={[
          { label: "field.name", render: (d) => <div><p className="font-medium">{d.name}</p><p className="text-xs text-muted-foreground">{d.licenseNumber} · {d.type}</p></div> },
          { label: "field.phone", render: (d) => d.phone },
          { label: type === "bus" ? "field.assignedBus" : "field.assignedTruck", render: (d) => d.vehicles.map((v) => v.plateNumber).join(", ") || "—" },
          { label: "field.account", render: (d) => <LoginBadge has={d.hasAccount} /> },
          { label: "field.status", render: (d) => <Badge variant={d.isActive ? "success" : "muted"}>{d.isActive ? t("common.active") : t("common.inactive")}</Badge> },
        ]}
      />
      <CredentialsDialog value={created} onClose={() => setCreated(null)} />
      <CreateLoginDialog target={loginFor && { name: loginFor.name, email: loginFor.email, endpoint: `${path}/${loginFor.id}/login` }} onClose={() => setLoginFor(null)} />
      <ResetPasswordDialog target={resetFor && resetFor.userId ? { userId: resetFor.userId, name: resetFor.name, email: resetFor.email ?? "", isAdmin: false } : null} onClose={() => setResetFor(null)} />
    </>
  );
};

export const DriversPanel = () => {
  const [tab, setTab] = useState<"bus" | "truck">("bus");
  return (
    <div>
      <Tabs tabs={[{ key: "bus", label: "fleet.busDrivers" }, { key: "truck", label: "fleet.truckDrivers" }]} value={tab} onChange={(k) => setTab(k as "bus" | "truck")} />
      <DriverManager key={tab} type={tab} />
    </div>
  );
};

// ───────────────────────── Trips ─────────────────────────
const nextStatuses: Record<TripStatus, TripStatus[]> = {
  Scheduled: ["InProgress", "Delayed", "Cancelled"],
  InProgress: ["Delayed", "Completed", "Cancelled"],
  Delayed: ["InProgress", "Completed", "Cancelled"],
  Completed: [],
  Cancelled: [],
};

const TripStatusAction = ({ path, status, onDone }: { path: string; status: TripStatus; onDone: () => void }) => {
  const { t } = useLanguage();
  const m = useMutation({
    mutationFn: (s: TripStatus) => api.patch(`${path}/status`, { status: s }),
    onSuccess: () => { toast.success(t("common.saved")); onDone(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (nextStatuses[status].length === 0) return null;
  return (
    <select aria-label={t("reports.changeStatus")} className="bg-secondary/50 border border-border rounded-lg px-2 py-1 text-xs" value="" disabled={m.isPending}
      onChange={(e) => e.target.value && m.mutate(e.target.value as TripStatus)}>
      <option value="">{t("reports.changeStatus")}</option>
      {nextStatuses[status].map((s) => <option key={s} value={s}>{t(`tripStatus.${s}` as TranslationKey)}</option>)}
    </select>
  );
};

/** A trip's vehicle option, carrying its assigned driver so picking the vehicle fills in the driver. */
const withDriver = (v: VehicleDto, label: string, t: (k: TranslationKey) => string): Option => {
  const d = v.drivers[0];
  return { value: String(v.id), label: `${label} · ${d ? d.name : t("trip.noAssignedDriver")}`, meta: { driverId: d ? String(d.id) : null } };
};

const statusFilter = (t: (k: TranslationKey) => string) => ({ key: "status", label: "field.status" as TranslationKey, options: TRIP_STATUSES.map((s) => ({ value: s, label: t(`tripStatus.${s}` as TranslationKey) })) });

const BusTripManager = () => {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const company = (f: FormValues) => f.companyId ?? user?.companyId ?? null;
  const fields: FieldDef[] = [
    ...(isAdmin ? [{ key: "companyId", label: "field.company", type: "select", required: true, options: companyOptions } as FieldDef] : []),
    { key: "busId", label: "field.bus", type: "select", required: true, blockedWhen: (f) => needsCompany(company(f)), emptyText: "select.noBuses",
      searchable: true,
      options: (f, search) => ({ key: ["buses", company(f), search], load: () => loadOptions<VehicleDto>(`/api/buses${qs({ companyId: company(f), isActive: true, search, pageSize: 20 })}`, (b) => withDriver(b, `${b.plateNumber} (${b.capacity})`, t)) }),
      onPick: (o, setValue) => setValue("busDriverId", (o?.meta?.driverId as string | null) ?? null) },
    { key: "busDriverId", label: "field.driver", type: "select", blockedWhen: (f) => needsCompany(company(f)), emptyText: "select.noDrivers", help: "trip.driverFromVehicle",
      searchable: true,
      options: (f, search) => ({ key: ["bus-drivers", company(f), search], load: () => loadOptions<DriverDto>(`/api/bus-drivers${qs({ companyId: company(f), isActive: true, search, pageSize: 20 })}`, (d) => ({ value: String(d.id), label: d.name })) }) },
    { key: "startTime", label: "field.start", type: "datetime", required: true },
    { key: "endTime", label: "field.end", type: "datetime", required: true },
    { key: "routeName", label: "field.route", type: "text", maxLength: 100 },
    { key: "startLocationName", label: "field.startLocation", type: "text", maxLength: 200, geocode: { lat: "startLatitude", lng: "startLongitude" } },
    { key: "startLatitude", label: "field.latitude", type: "number", min: -90, max: 90 },
    { key: "startLongitude", label: "field.longitude", type: "number", min: -180, max: 180 },
    { key: "destinationName", label: "field.destination", type: "text", maxLength: 200, geocode: { lat: "destinationLatitude", lng: "destinationLongitude" } },
    { key: "destinationLatitude", label: "field.latitude", type: "number", min: -90, max: 90 },
    { key: "destinationLongitude", label: "field.longitude", type: "number", min: -180, max: 180 },
    { key: "employeeIds", label: "field.employees", type: "multiselect", blockedWhen: (f) => needsCompany(company(f)), emptyText: "select.noEmployees",
      searchable: true,
      options: (f, search) => ({ key: ["employees", company(f), search], load: () => loadOptions<EmployeeDto>(`/api/employees${qs({ companyId: company(f), isActive: true, search, pageSize: 20 })}`, (e) => ({ value: String(e.id), label: `${e.name} · ${e.pickupLocation}` })) }) },
  ];
  return (
    <EntityManager<BusTripDto>
      title="trips.bus" endpoint="/api/bus-trips" queryKey="bus-trips" fields={fields}
      fetchDetail={(row) => api.get<BusTripDto>(`/api/bus-trips/${row.id}`)}
      emptyForm={() => ({ employeeIds: [], companyId: user?.companyId?.toString() ?? null })}
      toForm={(trip) => ({
        companyId: String(trip.companyId), busId: String(trip.busId), busDriverId: trip.busDriverId?.toString() ?? null,
        startTime: toLocalInput(trip.startTime), endTime: toLocalInput(trip.endTime), routeName: trip.routeName,
        startLocationName: trip.start?.name, startLatitude: trip.start?.latitude, startLongitude: trip.start?.longitude,
        destinationName: trip.destination?.name, destinationLatitude: trip.destination?.latitude, destinationLongitude: trip.destination?.longitude,
        employeeIds: (trip.employees ?? []).map((e) => String(e.employeeId)),
        __labels: {
          busId: { [trip.busId]: trip.busPlateNumber },
          busDriverId: trip.busDriverId ? { [trip.busDriverId]: trip.busDriverName ?? "" } : {},
          employeeIds: Object.fromEntries((trip.employees ?? []).map((e) => [String(e.employeeId), e.name])),
        },
      })}
      fromForm={(f) => ({
        busId: num(f.busId), busDriverId: num(f.busDriverId), startTime: fromLocalInput(String(f.startTime ?? "")), endTime: fromLocalInput(String(f.endTime ?? "")),
        routeName: str(f.routeName), startLocationName: str(f.startLocationName), startLatitude: num(f.startLatitude), startLongitude: num(f.startLongitude),
        destinationName: str(f.destinationName), destinationLatitude: num(f.destinationLatitude), destinationLongitude: num(f.destinationLongitude),
        employeeIds: ((f.employeeIds as string[]) ?? []).map(Number),
      })}
      canEdit={(trip) => trip.status !== "Completed" && trip.status !== "Cancelled"}
      filters={[statusFilter(t)]}
      extraActions={(trip, refresh) => <TripStatusAction path={`/api/bus-trips/${trip.id}`} status={trip.status} onDone={refresh} />}
      columns={[
        { label: "field.route", render: (trip) => <div><p className="font-medium">#{trip.id} {trip.routeName ?? ""}</p><p className="text-xs text-muted-foreground">{trip.start?.name ?? "—"} → {trip.destination?.name ?? "—"}</p></div> },
        { label: "field.bus", render: (trip) => trip.busPlateNumber },
        { label: "field.driver", render: (trip) => trip.busDriverName ?? "—" },
        { label: "field.start", render: (trip) => <span className="text-xs">{formatDateTime(trip.startTime, language)}</span> },
        { label: "field.employees", render: (trip) => trip.employeeCount },
        { label: "field.status", render: (trip) => <Badge variant={statusVariant(trip.status)}>{t(`tripStatus.${trip.status}` as TranslationKey)}</Badge> },
      ]}
    />
  );
};

const TruckTripManager = () => {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const company = (f: FormValues) => f.companyId ?? user?.companyId ?? null;
  const fields: FieldDef[] = [
    ...(isAdmin ? [{ key: "companyId", label: "field.company", type: "select", required: true, options: companyOptions } as FieldDef] : []),
    { key: "truckId", label: "field.truck", type: "select", required: true, blockedWhen: (f) => needsCompany(company(f)), emptyText: "select.noTrucks",
      searchable: true,
      options: (f, search) => ({ key: ["trucks", company(f), search], load: () => loadOptions<VehicleDto>(`/api/trucks${qs({ companyId: company(f), isActive: true, search, pageSize: 20 })}`, (b) => withDriver(b, b.plateNumber, t)) }),
      onPick: (o, setValue) => setValue("truckDriverId", (o?.meta?.driverId as string | null) ?? null) },
    { key: "truckDriverId", label: "field.driver", type: "select", blockedWhen: (f) => needsCompany(company(f)), emptyText: "select.noDrivers", help: "trip.driverFromVehicle",
      searchable: true,
      options: (f, search) => ({ key: ["truck-drivers", company(f), search], load: () => loadOptions<DriverDto>(`/api/truck-drivers${qs({ companyId: company(f), isActive: true, search, pageSize: 20 })}`, (d) => ({ value: String(d.id), label: d.name })) }) },
    { key: "startTime", label: "field.start", type: "datetime", required: true },
    { key: "endTime", label: "field.end", type: "datetime", required: true },
    { key: "cargoDescription", label: "field.cargo", type: "textarea", maxLength: 500 },
    { key: "originName", label: "field.origin", type: "text", maxLength: 200, geocode: { lat: "originLatitude", lng: "originLongitude" } },
    { key: "originLatitude", label: "field.latitude", type: "number", min: -90, max: 90 },
    { key: "originLongitude", label: "field.longitude", type: "number", min: -180, max: 180 },
    { key: "destinationName", label: "field.destination", type: "text", maxLength: 200, geocode: { lat: "destinationLatitude", lng: "destinationLongitude" } },
    { key: "destinationLatitude", label: "field.latitude", type: "number", min: -90, max: 90 },
    { key: "destinationLongitude", label: "field.longitude", type: "number", min: -180, max: 180 },
  ];
  return (
    <EntityManager<TruckTripDto>
      title="trips.truck" endpoint="/api/truck-trips" queryKey="truck-trips" fields={fields}
      emptyForm={() => ({ companyId: user?.companyId?.toString() ?? null })}
      toForm={(trip) => ({
        companyId: String(trip.companyId), truckId: String(trip.truckId), truckDriverId: trip.truckDriverId?.toString() ?? null,
        startTime: toLocalInput(trip.startTime), endTime: toLocalInput(trip.endTime), cargoDescription: trip.cargoDescription,
        originName: trip.origin?.name, originLatitude: trip.origin?.latitude, originLongitude: trip.origin?.longitude,
        destinationName: trip.destination?.name, destinationLatitude: trip.destination?.latitude, destinationLongitude: trip.destination?.longitude,
        __labels: {
          truckId: { [trip.truckId]: trip.truckPlateNumber },
          truckDriverId: trip.truckDriverId ? { [trip.truckDriverId]: trip.truckDriverName ?? "" } : {},
        },
      })}
      fromForm={(f) => ({
        truckId: num(f.truckId), truckDriverId: num(f.truckDriverId), startTime: fromLocalInput(String(f.startTime ?? "")), endTime: fromLocalInput(String(f.endTime ?? "")),
        cargoDescription: str(f.cargoDescription), originName: str(f.originName), originLatitude: num(f.originLatitude), originLongitude: num(f.originLongitude),
        destinationName: str(f.destinationName), destinationLatitude: num(f.destinationLatitude), destinationLongitude: num(f.destinationLongitude),
      })}
      canEdit={(trip) => trip.status !== "Completed" && trip.status !== "Cancelled"}
      filters={[statusFilter(t)]}
      extraActions={(trip, refresh) => <TripStatusAction path={`/api/truck-trips/${trip.id}`} status={trip.status} onDone={refresh} />}
      columns={[
        { label: "field.destination", render: (trip) => <div><p className="font-medium">{trip.reference} · {trip.destination?.name ?? "—"}</p><p className="text-xs text-muted-foreground">{trip.cargoDescription ?? ""}</p></div> },
        { label: "field.truck", render: (trip) => trip.truckPlateNumber },
        { label: "field.driver", render: (trip) => trip.truckDriverName ?? "—" },
        { label: "field.start", render: (trip) => <span className="text-xs">{formatDateTime(trip.startTime, language)}</span> },
        { label: "field.status", render: (trip) => <Badge variant={statusVariant(trip.status)}>{t(`tripStatus.${trip.status}` as TranslationKey)}</Badge> },
      ]}
    />
  );
};

export const TripsPanel = () => {
  const [tab, setTab] = useState<"bus" | "truck">("bus");
  return (
    <div>
      <Tabs tabs={[{ key: "bus", label: "trips.bus" }, { key: "truck", label: "trips.truck" }]} value={tab} onChange={(k) => setTab(k as "bus" | "truck")} />
      {tab === "bus" ? <BusTripManager /> : <TruckTripManager />}
    </div>
  );
};

// ───────────────────────── Maintenance ─────────────────────────
const MaintenanceManager = ({ type }: { type: "bus" | "truck" }) => {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const manager = user?.role === "admin";
  const vehiclesPath = type === "bus" ? "/api/buses" : "/api/trucks";
  const fields: FieldDef[] = [
    { key: "vehicleId", label: "field.vehicle", type: "select", required: true, showWhen: (f) => !f.__editing,
      options: () => ({ key: [vehiclesPath], load: () => loadOptions<VehicleDto>(`${vehiclesPath}?pageSize=100`, (v) => ({ value: String(v.id), label: `${v.plateNumber}${v.companyName ? ` · ${v.companyName}` : ""}` })) }) },
    { key: "issueDescription", label: "field.issue", type: "textarea", required: true, maxLength: 1000 },
    { key: "priority", label: "field.priority", type: "select", required: true, options: PRIORITIES.map((p) => ({ value: p, label: t(`priority.${p}` as TranslationKey) })) },
    { key: "status", label: "field.status", type: "select", required: true, showWhen: (f) => !!f.__editing, options: MAINTENANCE_STATUSES.map((s) => ({ value: s, label: t(`maint.${s}` as TranslationKey) })) },
    { key: "resolutionNotes", label: "field.notes", type: "textarea", maxLength: 1000, showWhen: (f) => !!f.__editing },
  ];
  return (
    <EntityManager<MaintenanceDto>
      title={type === "bus" ? "fleet.buses" : "fleet.trucks"} endpoint={`/api/maintenance/${type}`} queryKey={`maintenance-${type}`} fields={fields}
      emptyForm={() => ({ priority: "Medium" })}
      toForm={(m) => ({ __editing: true, issueDescription: m.issueDescription, priority: m.priority, status: m.status, resolutionNotes: m.resolutionNotes })}
      fromForm={(f) => ({ vehicleId: num(f.vehicleId), issueDescription: f.issueDescription, priority: f.priority, status: f.status, resolutionNotes: str(f.resolutionNotes) })}
      canEdit={() => manager} canDelete={() => manager}
      filters={[
        { key: "status", label: "field.status", options: MAINTENANCE_STATUSES.map((s) => ({ value: s, label: t(`maint.${s}` as TranslationKey) })) },
        { key: "priority", label: "field.priority", options: PRIORITIES.map((p) => ({ value: p, label: t(`priority.${p}` as TranslationKey) })) },
      ]}
      columns={[
        { label: "field.vehicle", render: (m) => <span className="font-medium">{m.plateNumber}</span> },
        { label: "field.issue", render: (m) => <div className="max-w-xs"><p className="line-clamp-2">{m.issueDescription}</p>{m.resolutionNotes && <p className="text-xs text-muted-foreground mt-1">{m.resolutionNotes}</p>}</div> },
        { label: "field.priority", render: (m) => <Badge variant={statusVariant(m.priority)}>{t(`priority.${m.priority}` as TranslationKey)}</Badge> },
        { label: "field.createdAt", render: (m) => <span className="text-xs">{formatDateTime(m.requestDate, language)}{m.createdByName ? ` · ${m.createdByName}` : ""}</span> },
        { label: "field.status", render: (m) => <Badge variant={statusVariant(m.status)}>{t(`maint.${m.status}` as TranslationKey)}</Badge> },
      ]}
    />
  );
};

export const MaintenancePanel = ({ only }: { only?: "bus" | "truck" }) => {
  const [tab, setTab] = useState<"bus" | "truck">(only ?? "bus");
  if (only) return <MaintenanceManager type={only} />;
  return (
    <div>
      <Tabs tabs={[{ key: "bus", label: "fleet.buses" }, { key: "truck", label: "fleet.trucks" }]} value={tab} onChange={(k) => setTab(k as "bus" | "truck")} />
      <MaintenanceManager key={tab} type={tab} />
    </div>
  );
};

export type { Option };
