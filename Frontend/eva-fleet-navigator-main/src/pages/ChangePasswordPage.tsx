import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Loader2, Lock, LogOut } from "lucide-react";
import { AuthShell } from "./AuthPages";
import PasswordField from "@/components/common/PasswordField";
import SignOutDialog from "@/components/SignOutDialog";
import { inputClass } from "@/components/common/DataState";
import { roleHome, useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { api, errorMessage } from "@/lib/api";
import { passwordOk } from "@/lib/password";
import type { AuthResponse } from "@/lib/types";

/**
 * /change-password – shown after the first sign-in (and after an administrator reset) while the person still
 * uses the password the administrator gave them. The server refuses every other request until this is done.
 */
const ChangePasswordPage = () => {
  const { user, loading, applyAuth } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [signOut, setSignOut] = useState(false);

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.mustChangePassword) return <Navigate to={roleHome[user.role]} replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!current) return setError(t("login.error.fields"));
    if (!passwordOk(next)) return setError(t("auth.passwordRules"));
    if (next !== confirm) return setError(t("auth.passwordMismatch"));
    if (next === current) return setError(t("auth.firstLogin.same"));
    setBusy(true);
    try {
      const auth = await api.post<AuthResponse>("/api/auth/change-password", { currentPassword: current, newPassword: next });
      applyAuth(auth);
      navigate(roleHome[user.role], { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t("auth.firstLogin.title")} subtitle={t("auth.firstLogin.desc")}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm"><span className="text-muted-foreground">{t("auth.signedInAs")}</span> <span className="font-semibold">{user.name}</span> · {user.email}</p>
        <div>
          <label htmlFor="cp-current" className="block text-xs tracking-[0.12em] uppercase text-muted-foreground mb-1.5">{t("auth.firstLogin.current")}</label>
          <div className="relative">
            <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input id="cp-current" type="password" autoComplete="current-password" className={`${inputClass} ps-9`} value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor="cp-new" className="block text-xs tracking-[0.12em] uppercase text-muted-foreground mb-1.5">{t("auth.newPassword")}</label>
          <PasswordField id="cp-new" value={next} confirm={confirm} onChange={(p, c) => { setNext(p); setConfirm(c); }} />
        </div>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="btn-premium w-full flex items-center justify-center gap-3 disabled:opacity-70 min-h-[48px]">
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : t("auth.firstLogin.submit")}
        </button>
        <button type="button" onClick={() => setSignOut(true)} className="w-full text-xs text-muted-foreground hover:text-primary inline-flex items-center justify-center gap-1.5">
          <LogOut className="w-3.5 h-3.5" /> {t("logout.confirm")}
        </button>
      </form>
      <SignOutDialog open={signOut} onOpenChange={setSignOut} onSignedOut={() => navigate("/login", { replace: true })} />
    </AuthShell>
  );
};

export default ChangePasswordPage;
