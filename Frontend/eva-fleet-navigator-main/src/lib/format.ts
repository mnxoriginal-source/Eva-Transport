import type { Language } from "@/contexts/LanguageContext";

const locale = (lang: Language) => (lang === "ar" ? "ar-EG" : "en-GB");

export function formatDateTime(iso: string | null | undefined, lang: Language = "en") {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(locale(lang), { dateStyle: "medium", timeStyle: "short" });
}

export function formatTime(iso: string | null | undefined, lang: Language = "en") {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(locale(lang), { hour: "2-digit", minute: "2-digit" });
}

export function timeAgo(iso: string | null | undefined, lang: Language = "en") {
  if (!iso) return "—";
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale(lang), { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.round(diff), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}

/** ISO (UTC) → value for <input type="datetime-local"> in the browser's local time. */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** <input type="datetime-local"> value → ISO UTC string. */
export function fromLocalInput(value: string) {
  return value ? new Date(value).toISOString() : null;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
