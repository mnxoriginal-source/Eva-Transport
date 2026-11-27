import { ReactNode, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle, Loader2, Lock, Mail, KeyRound, UserIcon } from "lucide-react";
import evaLogo from "@/assets/eva-logo.png";
import ParticleField from "@/components/ParticleField";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import { useLanguage } from "@/contexts/LanguageContext";
import { api, errorMessage } from "@/lib/api";
import type { InvitationInfoDto, SetupStatusDto } from "@/lib/types";

/** Shared shell matching the login page look. */
export const AuthShell = ({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) => {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen flex items-center justify-center bg-background relative overflow-hidden p-5">
      <ParticleField count={12} />
      <div className="absolute top-5 right-5 z-20 flex items-center gap-2">
        <LanguageSwitcher />
        <ThemeToggle />
      </div>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md relative z-10 glass-card-premium p-8">
        <div className="flex items-center gap-3 mb-8">
          <img src={evaLogo} alt="EVA Transport" className="h-10 w-auto rounded-lg" />
          <span className="font-display font-bold text-lg">EVA Transport</span>
        </div>
        <h1 className="font-display text-2xl font-bold mb-1">{title}</h1>
        <div className="w-10 h-0.5 bg-primary mt-3 mb-4" />
        {subtitle && <p className="text-sm text-muted-foreground mb-6">{subtitle}</p>}
        {children}
        <div className="mt-6"><Link to="/login" className="text-xs text-muted-foreground hover:text-primary">{t("auth.backToLogin")}</Link></div>
      </motion.div>
    </div>
  );
};

const Field = ({ icon: Icon, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { icon: React.ElementType }) => (
  <div className="relative group">
    <Icon className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
    <input {...props} className="w-full bg-transparent border-b border-border pl-7 pb-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary transition-all duration-300 input-glow" />
  </div>
);

const Done = ({ text }: { text: string }) => (
  <div className="flex flex-col items-center gap-4 py-4 text-center">
    <div className="w-16 h-16 rounded-full bg-success/10 border border-success/30 flex items-center justify-center"><CheckCircle className="w-8 h-8 text-success" /></div>
    <p className="text-sm">{text}</p>
  </div>
);

const Submit = ({ busy, children }: { busy: boolean; children: ReactNode }) => (
  <button type="submit" disabled={busy} className="btn-premium w-full flex items-center justify-center gap-3 mt-2 disabled:opacity-70 min-h-[48px]">
    {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : children}
  </button>
);

const usePasswordPair = () => {
  const { t } = useLanguage();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const validate = () => {
    if (password !== confirm) return t("auth.passwordMismatch");
    if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) return t("auth.passwordRules");
    return "";
  };
  return { password, setPassword, confirm, setConfirm, validate };
};

/** /accept-invitation?token=… – the invited user sets their own password. */
export const AcceptInvitationPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [info, setInfo] = useState<InvitationInfoDto | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const pw = usePasswordPair();

  useEffect(() => {
    if (!token) { setError(t("auth.reset.invalidLink")); setChecking(false); return; }
    api.post<InvitationInfoDto>("/api/auth/invitations/validate", { token }, { skipAuthRefresh: true })
      .then(setInfo).catch((e) => setError(errorMessage(e))).finally(() => setChecking(false));
  }, [token, t]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = pw.validate();
    if (v) return setError(v);
    setBusy(true);
    setError("");
    try {
      await api.post("/api/auth/invitations/accept", { token, password: pw.password }, { skipAuthRefresh: true });
      setDone(true);
      setTimeout(() => navigate("/login"), 2500);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t("auth.invite.title")} subtitle={t("auth.invite.desc")}>
      {checking && <p className="text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />{t("auth.invite.checking")}</p>}
      {done && <Done text={t("auth.invite.done")} />}
      {!checking && !done && info && (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <div className="text-sm p-3 rounded-lg bg-secondary/50">
            <p className="font-medium">{info.fullName}</p>
            <p className="text-xs text-muted-foreground">{info.email} · {info.role}{info.companyName ? ` · ${info.companyName}` : ""}</p>
          </div>
          <Field icon={Lock} type="password" autoComplete="new-password" placeholder={t("auth.newPassword")} value={pw.password} onChange={(e) => pw.setPassword(e.target.value)} />
          <Field icon={Lock} type="password" autoComplete="new-password" placeholder={t("login.confirm")} value={pw.confirm} onChange={(e) => pw.setConfirm(e.target.value)} />
          <p className="text-xs text-muted-foreground">{t("auth.passwordRules")}</p>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <Submit busy={busy}>{t("auth.invite.activate")}</Submit>
        </form>
      )}
      {!checking && !done && !info && error && <p className="text-sm text-destructive" role="alert">{error}</p>}
    </AuthShell>
  );
};

/** /reset-password?uid=…&token=… */
export const ResetPasswordPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const userId = params.get("uid") ?? "";
  const token = params.get("token") ?? "";
  const [error, setError] = useState(!userId || !token ? t("auth.reset.invalidLink") : "");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const pw = usePasswordPair();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = pw.validate();
    if (v) return setError(v);
    setBusy(true);
    setError("");
    try {
      await api.post("/api/auth/reset-password", { userId, token, newPassword: pw.password }, { skipAuthRefresh: true });
      setDone(true);
      setTimeout(() => navigate("/login"), 2500);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t("auth.reset.title")}>
      {done ? <Done text={t("auth.reset.done")} /> : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <Field icon={Lock} type="password" autoComplete="new-password" placeholder={t("auth.newPassword")} value={pw.password} onChange={(e) => pw.setPassword(e.target.value)} disabled={!userId || !token} />
          <Field icon={Lock} type="password" autoComplete="new-password" placeholder={t("login.confirm")} value={pw.confirm} onChange={(e) => pw.setConfirm(e.target.value)} disabled={!userId || !token} />
          <p className="text-xs text-muted-foreground">{t("auth.passwordRules")}</p>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <Submit busy={busy}>{t("auth.reset.title")}</Submit>
        </form>
      )}
    </AuthShell>
  );
};

/** /setup – one-time creation of the first administrator (needs the server's setup token). */
export const SetupPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [status, setStatus] = useState<SetupStatusDto | null>(null);
  const [form, setForm] = useState({ setupToken: "", fullName: "", email: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const pw = usePasswordPair();

  useEffect(() => {
    api.get<SetupStatusDto>("/api/setup/status", { skipAuthRefresh: true }).then(setStatus).catch((e) => setError(errorMessage(e)));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.setupToken || form.fullName.trim().length < 2 || !form.email) return setError(t("login.error.fields"));
    const v = pw.validate();
    if (v) return setError(v);
    setBusy(true);
    setError("");
    try {
      await api.post("/api/setup/admin", { ...form, password: pw.password }, { skipAuthRefresh: true });
      setDone(true);
      setTimeout(() => navigate("/login"), 3000);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t("auth.setup.title")} subtitle={t("auth.setup.desc")}>
      {done ? <Done text={t("auth.setup.done")} /> : status && !status.requiresSetup ? (
        <p className="text-sm">{t("auth.setup.complete")}</p>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <Field icon={KeyRound} type="password" autoComplete="off" placeholder={t("auth.setup.token")} value={form.setupToken} onChange={(e) => setForm((f) => ({ ...f, setupToken: e.target.value }))} />
          <Field icon={UserIcon} placeholder={t("login.name.placeholder")} value={form.fullName} maxLength={150} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} />
          <Field icon={Mail} type="email" autoComplete="email" placeholder={t("login.email.placeholder")} value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <Field icon={Lock} type="password" autoComplete="new-password" placeholder={t("login.password")} value={pw.password} onChange={(e) => pw.setPassword(e.target.value)} />
          <Field icon={Lock} type="password" autoComplete="new-password" placeholder={t("login.confirm")} value={pw.confirm} onChange={(e) => pw.setConfirm(e.target.value)} />
          <p className="text-xs text-muted-foreground">{t("auth.passwordRules")}</p>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <Submit busy={busy}>{t("common.create")}</Submit>
        </form>
      )}
    </AuthShell>
  );
};
