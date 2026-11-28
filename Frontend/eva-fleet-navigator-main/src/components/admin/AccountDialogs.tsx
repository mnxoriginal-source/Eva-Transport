import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Copy, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import PasswordField from "@/components/common/PasswordField";
import { passwordOk } from "@/lib/password";
import { inputClass } from "@/components/common/DataState";
import { useLanguage } from "@/contexts/LanguageContext";
import { api, ApiError, errorMessage } from "@/lib/api";
import type { AccountDto } from "@/lib/types";

export interface Credentials { name: string; email: string; password: string; mustChange: boolean }

/** Shown once after an account is created or its password is reset. The password is never stored by the UI. */
export const CredentialsDialog = ({ value, onClose, reset = false }: { value: Credentials | null; onClose: () => void; reset?: boolean }) => {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  const text = `${t("field.email")}: ${value.email}\n${t("login.password")}: ${value.password}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("account.copyFailed"));
    }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) { setCopied(false); onClose(); } }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{reset ? t("account.resetDone") : t("account.created")}</DialogTitle>
          <DialogDescription>{t("account.giveDetails").replace("{name}", value.name)}</DialogDescription>
        </DialogHeader>
        <div className="rounded-xl bg-secondary/50 p-4 font-mono text-sm space-y-1 break-all" data-testid="credentials">
          <p><span className="text-muted-foreground">{t("field.email")}:</span> {value.email}</p>
          <p><span className="text-muted-foreground">{t("login.password")}:</span> {value.password}</p>
        </div>
        <p className="text-xs text-muted-foreground">{value.mustChange ? t("account.mustChangeNote") : t("account.shownOnce")}</p>
        <DialogFooter className="gap-2">
          <button type="button" onClick={copy} className="px-4 py-2 rounded-lg border border-border text-sm inline-flex items-center gap-2">
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? t("account.copied") : t("account.copy")}
          </button>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">{t("account.done")}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const usePasswordState = () => {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  return { password, confirm, set: (p: string, c: string) => { setPassword(p); setConfirm(c); }, clear: () => { setPassword(""); setConfirm(""); } };
};

/** "Create login" for an employee / driver record that was created before logins were mandatory. */
export const CreateLoginDialog = ({ target, onClose }: {
  target: { name: string; email: string | null; endpoint: string } | null; onClose: () => void;
}) => {
  const { t } = useLanguage();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const pw = usePasswordState();
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Credentials | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  if (target && seen !== target.endpoint) { setSeen(target.endpoint); setEmail(target.email ?? ""); pw.clear(); setError(""); }

  const save = useMutation({
    mutationFn: () => api.post<AccountDto>(target!.endpoint, { email: email.trim(), password: pw.password }),
    onSuccess: (a) => {
      ["employees", "bus-drivers", "truck-drivers", "users", "options"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      setCreated({ name: a.fullName, email: a.email, password: pw.password, mustChange: true });
      pw.clear();
      onClose();
    },
    onError: (e) => setError(e instanceof ApiError && e.fieldErrors ? Object.values(e.fieldErrors).flat()[0] ?? e.message : errorMessage(e)),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return setError(t("common.required"));
    if (!passwordOk(pw.password)) return setError(t("auth.passwordRules"));
    if (pw.password !== pw.confirm) return setError(t("auth.passwordMismatch"));
    setError("");
    save.mutate();
  };

  return (
    <>
      <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("account.createLogin")} · {target?.name}</DialogTitle>
            <DialogDescription>{t("account.createLoginDesc")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="cl-email" className="block text-xs tracking-[0.12em] uppercase text-muted-foreground mb-1.5">{t("field.email")} *</label>
              <input id="cl-email" type="email" className={inputClass} value={email} maxLength={256} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label htmlFor="cl-password" className="block text-xs tracking-[0.12em] uppercase text-muted-foreground mb-1.5">{t("login.password")} *</label>
              <PasswordField id="cl-password" value={pw.password} confirm={pw.confirm} onChange={pw.set} />
            </div>
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <DialogFooter className="gap-2">
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-border text-sm">{t("common.cancel")}</button>
              <button type="submit" disabled={save.isPending} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60 inline-flex items-center gap-2">
                {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} {t("account.createLogin")}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <CredentialsDialog value={created} onClose={() => setCreated(null)} />
    </>
  );
};

/** Administrator sets a new password for someone (all of that person's sessions are signed out). */
export const ResetPasswordDialog = ({ target, onClose }: {
  target: { userId: string; name: string; email: string; isAdmin: boolean } | null; onClose: () => void;
}) => {
  const { t } = useLanguage();
  const pw = usePasswordState();
  const [error, setError] = useState("");
  const [done, setDone] = useState<Credentials | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  if (target && seen !== target.userId) { setSeen(target.userId); pw.clear(); setError(""); }

  const save = useMutation({
    mutationFn: () => api.post(`/api/users/${target!.userId}/reset-password`, { newPassword: pw.password }),
    onSuccess: () => {
      setDone({ name: target!.name, email: target!.email, password: pw.password, mustChange: !target!.isAdmin });
      pw.clear();
      onClose();
    },
    onError: (e) => setError(errorMessage(e)),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordOk(pw.password)) return setError(t("auth.passwordRules"));
    if (pw.password !== pw.confirm) return setError(t("auth.passwordMismatch"));
    setError("");
    save.mutate();
  };

  return (
    <>
      <Dialog open={!!target} onOpenChange={(o) => { if (!o) { setSeen(null); onClose(); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("account.resetPassword")} · {target?.name}</DialogTitle>
            <DialogDescription>{t("account.resetDesc")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <PasswordField id="rp-password" value={pw.password} confirm={pw.confirm} onChange={pw.set} />
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <DialogFooter className="gap-2">
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-border text-sm">{t("common.cancel")}</button>
              <button type="submit" disabled={save.isPending} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60 inline-flex items-center gap-2">
                {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} {t("account.resetPassword")}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <CredentialsDialog value={done} reset onClose={() => setDone(null)} />
    </>
  );
};
