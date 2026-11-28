import { Bus, AlertTriangle, CheckCircle, User, MessageSquare, Wrench, Megaphone } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { NotificationDto, NotificationType, PickupStatus } from "@/lib/types";
import type { Language, TranslationKey } from "@/contexts/LanguageContext";
import { translations } from "@/i18n/translations";
import { formatDateTime } from "@/lib/format";
import { pickupStatusKey } from "@/lib/labels";

export const notificationVisual: Record<NotificationType, { icon: React.ElementType; color: string }> = {
  Assignment: { icon: CheckCircle, color: "text-success" },
  Report: { icon: AlertTriangle, color: "text-warning" },
  ReportUpdate: { icon: AlertTriangle, color: "text-primary" },
  Trip: { icon: Bus, color: "text-primary" },
  Vehicle: { icon: Wrench, color: "text-warning" },
  Message: { icon: MessageSquare, color: "text-primary" },
  Account: { icon: User, color: "text-muted-foreground" },
  System: { icon: Megaphone, color: "text-primary" },
};

/** Maps a notification link to the dashboard tab that shows it. */
export function tabForLink(link: string | null, role: string | undefined): string | null {
  if (!link) return null;
  if (link.startsWith("/messages")) return "messages";
  if (link.startsWith("/reports")) return role === "worker" ? "report" : "reports";
  if (link.startsWith("/maintenance")) return role === "admin" ? "maintenance" : "reports";
  if (link.startsWith("/trips/truck")) return role === "truck-driver" ? "deliveries" : "trips";
  if (link.startsWith("/trips/bus")) return role === "bus-driver" ? "workers" : role === "worker" ? "dashboard" : "trips";
  return null;
}

export const useMarkRead = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.post(`/api/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
};

/**
 * Title and message of a notification in the reader's language. Server notifications carry a template (textKey) and
 * its values (textArgs); without one (broadcasts, older rows) the stored text is shown as it is.
 */
export function notificationText(n: Pick<NotificationDto, "title" | "message" | "textKey" | "textArgs">, t: (k: TranslationKey) => string, language: Language): { title: string; message: string } {
  const titleKey = `nt.${n.textKey}.title` as TranslationKey;
  const messageKey = `nt.${n.textKey}.message` as TranslationKey;
  if (!n.textKey || !(titleKey in translations) || !(messageKey in translations)) return { title: n.title, message: n.message };
  const args = n.textArgs ?? {};
  const tr = (key: string, fallback: string) => (key in translations ? t(key as TranslationKey) : fallback);
  const value = (name: string, v: string | null | undefined): string => {
    if (v === null || v === undefined || v === "") return name === "destination" ? t("nt.destination") : "";
    if (/tripStatus$/i.test(name)) return tr(`tripStatus.${v}`, v);
    if (/ReportStatus$/.test(name)) return tr(`reportStatus.${v}`, v);
    if (name === "pickupStatus") return pickupStatusKey[v as PickupStatus] ? t(pickupStatusKey[v as PickupStatus]) : v;
    if (name === "reportType") return tr(`reportType.${v}`, v);
    if (name === "priority") return tr(`priority.${v}`, v);
    if (name === "start") return formatDateTime(v, language);
    return v;
  };
  const fill = (template: string) => template.replace(/\{(\w+)\}/g, (_, name: string) =>
    name === "noteSuffix" ? (args.note ? ` ${t("nt.notePrefix")} ${args.note}` : "")
    : name === "minutesSuffix" ? (args.minutes ? t("nt.minutesSuffix").replace("{minutes}", args.minutes) : "")
    : value(name, args[name]));
  return { title: fill(t(titleKey)), message: fill(t(messageKey)) };
}
