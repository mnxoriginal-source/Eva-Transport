import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage, TranslationKey } from "@/contexts/LanguageContext";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Info, KeyRound, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery } from "@tanstack/react-query";
import evaLogo from "@/assets/eva-logo.png";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { passwordOk } from "@/lib/password";
import type { AuthResponse, DriverDto, EmployeeDto, MeDto } from "@/lib/types";

const roleLabelKeys: Record<string, TranslationKey> = {
  worker: "role.worker",
  "bus-driver": "role.bus",
  "truck-driver": "role.truck",
  admin: "role.administrator",
};

/** One read-only line of the profile (non-admins cannot edit their details). */
const Row = ({ label, value }: { label: string; value: string | null | undefined }) => (
  <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 py-3 border-b border-border/40 last:border-0">
    <dt className="sm:w-44 shrink-0 text-xs tracking-[0.15em] uppercase text-muted-foreground">{label}</dt>
    <dd className="text-sm font-medium break-words">{value || "—"}</dd>
  </div>
);

const input = "w-full bg-secondary/50 border border-border rounded-xl px-4 py-3 text-sm text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all disabled:opacity-60";

const ProfilePage = () => {
  const { user, setMe, applyAuth } = useAuth();
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<MeDto>("/api/auth/me") });
  const employee = useQuery({
    queryKey: ["employees", "self", user?.employeeId],
    queryFn: () => api.get<EmployeeDto>(`/api/employees/${user!.employeeId}`),
    enabled: !!user?.employeeId && user.role === "worker",
  });
  const driverPath = user?.role === "bus-driver" ? `/api/bus-drivers/${user.busDriverId}` : user?.role === "truck-driver" ? `/api/truck-drivers/${user.truckDriverId}` : null;
  const driver = useQuery({
    queryKey: ["driver-self", driverPath],
    queryFn: () => api.get<DriverDto>(driverPath!),
    enabled: !!driverPath && !!(user?.busDriverId ?? user?.truckDriverId),
  });
  const isAdmin = user?.role === "admin";
  const [form, setForm] = useState({ fullName: "", phoneNumber: "" });
  useEffect(() => {
    if (me.data) setForm({ fullName: me.data.fullName, phoneNumber: me.data.phoneNumber ?? "" });
  }, [me.data]);

  const save = useMutation({
    mutationFn: () => api.put<MeDto>("/api/auth/me", { fullName: form.fullName.trim(), phoneNumber: form.phoneNumber.trim() || null }),
    onSuccess: (m) => { setMe(m); me.refetch(); toast.success(t("profile.saved")); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwError, setPwError] = useState("");
  const changePassword = useMutation({
    mutationFn: () => api.post<AuthResponse>("/api/auth/change-password", { currentPassword: pw.current, newPassword: pw.next }),
    onSuccess: (auth) => { applyAuth(auth); setPw({ current: "", next: "", confirm: "" }); toast.success(t("auth.passwordChanged")); },
    onError: (e) => setPwError(errorMessage(e)),
  });
  const submitPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPwError("");
    if (pw.next !== pw.confirm) return setPwError(t("auth.passwordMismatch"));
    if (!passwordOk(pw.next)) return setPwError(t("auth.passwordRules"));
    changePassword.mutate();
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-gradient-mesh">
      <div className="fixed inset-0 grid-bg opacity-20 pointer-events-none" />

      {/* Header */}
      <header className="relative z-10 flex items-center gap-4 px-6 lg:px-12 py-6 border-b border-border/30 bg-card/50 backdrop-blur-sm">
        <button onClick={() => navigate(-1)} className="text-muted-foreground hover:text-foreground transition-colors" aria-label={t("feature.back")}>
          <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
        </button>
        <img src={evaLogo} alt="EVA Transport" className="h-8 w-auto rounded-lg" />
        <h1 className="font-display font-bold text-lg truncate">{t("profile.title")}</h1>
        <div className="ms-auto flex items-center gap-2 shrink-0">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <div className="relative z-10 max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-card-premium p-6 sm:p-8">
          {/* Avatar */}
          <div className="flex flex-col items-center mb-8">
            <div className="w-24 h-24 rounded-full bg-primary/20 border-2 border-primary/30 flex items-center justify-center text-3xl font-display font-bold text-primary"
              style={{ boxShadow: "0 0 30px hsl(var(--glow-primary))" }}>
              {(me.data?.fullName ?? user.name).charAt(0).toUpperCase()}
            </div>
            <h2 className="font-display font-semibold text-xl mt-4">{me.data?.fullName ?? user.name}</h2>
            <span className="text-xs text-primary tracking-wider uppercase mt-1">{t(roleLabelKeys[user.role])}</span>
          </div>

          {me.isLoading && <p className="text-sm text-muted-foreground text-center"><Loader2 className="w-4 h-4 animate-spin inline me-2" />{t("common.loading")}</p>}
          {me.isError && <p className="text-sm text-destructive text-center">{errorMessage(me.error)}</p>}

          {me.data && !isAdmin && (
            <div data-testid="profile-readonly">
              <dl>
                <Row label={t("profile.fullname")} value={me.data.fullName} />
                <Row label={t("profile.email")} value={me.data.email} />
                <Row label={t("profile.phone")} value={me.data.phoneNumber ?? employee.data?.phone ?? driver.data?.phone} />
                <Row label={t("profile.role")} value={t(roleLabelKeys[user.role])} />
                <Row label={t("profile.company")} value={me.data.companyName} />
                {user.role === "worker" && <>
                  <Row label={t("field.pickupLocation")} value={employee.data?.pickupLocation} />
                  <Row label={t("field.department")} value={employee.data?.department} />
                </>}
                {driverPath && <>
                  <Row label={t("profile.license")} value={driver.data ? `${driver.data.licenseNumber} · ${driver.data.type}` : null} />
                  <Row label={t("profile.vehicle")} value={driver.data?.vehicles.map((v) => v.plateNumber).join(", ")} />
                </>}
                <Row label={t("field.lastLogin")} value={formatDateTime(me.data.lastLoginAt, language)} />
              </dl>
              <p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground p-3 rounded-xl bg-secondary/50">
                <Info className="w-4 h-4 mt-0.5 shrink-0 text-primary" /> {t("profile.readOnly")}
              </p>
            </div>
          )}

          {me.data && isAdmin && (
            <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (form.fullName.trim().length >= 2) save.mutate(); }}>
              <div>
                <label className="block text-xs tracking-[0.15em] uppercase text-muted-foreground mb-2">{t("profile.fullname")}</label>
                <input className={input} value={form.fullName} maxLength={150} required onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs tracking-[0.15em] uppercase text-muted-foreground mb-2">{t("profile.email")}</label>
                <input className={input} value={me.data.email} disabled />
              </div>
              <div>
                <label className="block text-xs tracking-[0.15em] uppercase text-muted-foreground mb-2">{t("profile.phone")}</label>
                <input className={input} type="tel" value={form.phoneNumber} maxLength={20} onChange={(e) => setForm((f) => ({ ...f, phoneNumber: e.target.value }))} />
              </div>
              {me.data.companyName && (
                <div>
                  <label className="block text-xs tracking-[0.15em] uppercase text-muted-foreground mb-2">{t("profile.company")}</label>
                  <input className={input} value={me.data.companyName} disabled />
                </div>
              )}
              {employee.data && (
                <div>
                  <label className="block text-xs tracking-[0.15em] uppercase text-muted-foreground mb-2">{t("field.pickupLocation")}</label>
                  <input className={input} value={`${employee.data.pickupLocation}${employee.data.department ? ` · ${employee.data.department}` : ""}`} disabled />
                </div>
              )}

              {/* Role (read-only) */}
              <div>
                <label className="block text-xs tracking-[0.15em] uppercase text-muted-foreground mb-2">{t("profile.role")}</label>
                <div className="px-4 py-3 rounded-xl bg-primary/10 border border-primary/20 text-sm text-primary font-medium">{t(roleLabelKeys[user.role])}</div>
              </div>
              <p className="text-xs text-muted-foreground">{t("field.lastLogin")}: {formatDateTime(me.data.lastLoginAt, language)}</p>

              <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={save.isPending}
                className="btn-premium w-full flex items-center justify-center gap-3 mt-4 disabled:opacity-70">
                {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {t("profile.save")}
              </motion.button>
            </form>
          )}
        </motion.div>

        {isAdmin && <motion.form initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} onSubmit={submitPassword} className="glass-card-premium p-6 sm:p-8 space-y-4">
          <h3 className="font-display font-semibold flex items-center gap-2"><KeyRound className="w-4 h-4 text-primary" />{t("auth.changePassword")}</h3>
          <input className={input} type="password" autoComplete="current-password" placeholder={t("auth.currentPassword")} value={pw.current} onChange={(e) => setPw((p) => ({ ...p, current: e.target.value }))} required />
          <input className={input} type="password" autoComplete="new-password" placeholder={t("auth.newPassword")} value={pw.next} onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))} required />
          <input className={input} type="password" autoComplete="new-password" placeholder={t("login.confirm")} value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} required />
          <p className="text-xs text-muted-foreground">{t("auth.passwordRules")}</p>
          {pwError && <p className="text-sm text-destructive" role="alert">{pwError}</p>}
          <button type="submit" disabled={changePassword.isPending} className="w-full py-3 rounded-xl border border-primary/30 text-primary text-sm font-medium hover:bg-primary/5 disabled:opacity-60 inline-flex items-center justify-center gap-2">
            {changePassword.isPending && <Loader2 className="w-4 h-4 animate-spin" />}{t("auth.changePassword")}
          </button>
        </motion.form>}
      </div>
    </div>
  );
};

export default ProfilePage;
