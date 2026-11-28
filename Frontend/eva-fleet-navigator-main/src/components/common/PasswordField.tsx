import { useState } from "react";
import { Eye, EyeOff, Wand2 } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { inputClass } from "./DataState";
import { generatePassword } from "@/lib/password";

/** Password + confirm with a show toggle, a "generate" button and the policy shown underneath. */
const PasswordField = ({ id, value, confirm, onChange, disabled }: {
  id: string; value: string; confirm: string; onChange: (password: string, confirm: string) => void; disabled?: boolean;
}) => {
  const { t } = useLanguage();
  const [show, setShow] = useState(false);
  const type = show ? "text" : "password";
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input id={id} className={inputClass} type={type} autoComplete="new-password" value={value} disabled={disabled}
          onChange={(e) => onChange(e.target.value, confirm)} />
        <button type="button" onClick={() => setShow((s) => !s)} className="px-3 rounded-xl bg-secondary hover:bg-secondary/80"
          aria-label={show ? t("pw.hide") : t("pw.show")} title={show ? t("pw.hide") : t("pw.show")}>
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
        <button type="button" disabled={disabled} onClick={() => { const pw = generatePassword(); onChange(pw, pw); setShow(true); }}
          className="px-3 rounded-xl bg-secondary hover:bg-secondary/80 inline-flex items-center gap-1 text-xs whitespace-nowrap" title={t("pw.generate")}>
          <Wand2 className="w-4 h-4" /> {t("pw.generate")}
        </button>
      </div>
      <input id={`${id}-confirm`} className={inputClass} type={type} autoComplete="new-password" placeholder={t("login.confirm")}
        aria-label={t("login.confirm")} value={confirm} disabled={disabled} onChange={(e) => onChange(value, e.target.value)} />
      <p className="text-[11px] text-muted-foreground">{t("auth.passwordRules")}</p>
    </div>
  );
};

export default PasswordField;
