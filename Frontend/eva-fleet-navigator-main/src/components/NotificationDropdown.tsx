import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, Bus, AlertTriangle, CheckCircle, Clock, User, MessageSquare, Wrench, Megaphone } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLanguage } from "@/contexts/LanguageContext";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { NotificationDto, NotificationType, PagedResult } from "@/lib/types";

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
  if (link.startsWith("/maintenance")) return role === "admin" || role === "supervisor" ? "maintenance" : "reports";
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

const NotificationDropdown = ({ onNavigate, role }: { onNavigate?: (tab: string) => void; role?: string }) => {
  const { t, language } = useLanguage();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [bellAnimate, setBellAnimate] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const list = useQuery({ queryKey: ["notifications", "recent"], queryFn: () => api.get<PagedResult<NotificationDto>>("/api/notifications?pageSize=15") });
  const unread = useQuery({ queryKey: ["notifications", "unread"], queryFn: () => api.get<{ count: number }>("/api/notifications/unread-count"), refetchInterval: 120_000 });
  const markRead = useMarkRead();
  const markAll = useMutation({ mutationFn: () => api.post("/api/notifications/read-all"), onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }) });
  const unreadCount = unread.data?.count ?? 0;

  // New real-time notifications ring the bell (RealtimeBridge refreshes the queries).
  const latest = list.data?.items[0]?.id;
  const prevLatest = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (prevLatest.current !== undefined && latest !== undefined && latest !== prevLatest.current) {
      setBellAnimate(true);
      setTimeout(() => setBellAnimate(false), 800);
    }
    prevLatest.current = latest;
  }, [latest]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleBellClick = () => {
    setBellAnimate(true);
    setOpen(!open);
    setTimeout(() => setBellAnimate(false), 800);
  };

  const openNotification = (n: NotificationDto) => {
    if (!n.isRead) markRead.mutate(n.id);
    const tab = tabForLink(n.link, role);
    if (tab && onNavigate) { onNavigate(tab); setOpen(false); }
  };

  return (
    <div ref={ref} className="relative z-[3000]">
      <button
        onClick={handleBellClick}
        className="relative p-2 rounded-lg hover:bg-secondary transition-colors"
        aria-label={t("notif.title")}
      >
        <Bell className={`w-5 h-5 text-muted-foreground ${bellAnimate ? "animate-bell-ring" : ""}`} />
        {unreadCount > 0 && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </motion.span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="absolute right-0 top-full z-[3000] mt-2 w-[calc(100vw-2rem)] max-w-96 glass-card-premium notification-panel overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/30">
              <h4 className="font-display font-semibold text-sm">{t("notif.title")}</h4>
              {unreadCount > 0 && (
                <button onClick={() => markAll.mutate()} className="text-xs text-primary hover:underline">
                  {t("notif.markall")}
                </button>
              )}
            </div>
            <div className="max-h-80 overflow-y-auto">
              {list.data?.items.length === 0 && <p className="px-4 py-6 text-sm text-muted-foreground text-center">{t("notif.empty")}</p>}
              {list.isError && <p className="px-4 py-6 text-sm text-destructive text-center">{t("common.error")}</p>}
              {list.data?.items.map((n) => {
                const v = notificationVisual[n.type] ?? notificationVisual.System;
                return (
                  <motion.div
                    key={n.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={`flex items-start gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors cursor-pointer ${!n.isRead ? "bg-primary/5" : ""}`}
                    onClick={() => openNotification(n)}
                  >
                    <div className={`mt-0.5 ${v.color}`}>
                      <v.icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm ${!n.isRead ? "font-medium" : ""}`}>{n.title}</p>
                      <p className="text-xs text-muted-foreground line-clamp-2">{n.message}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1"><Clock className="w-3 h-3" />{timeAgo(n.createdAt, language)}</p>
                    </div>
                    {!n.isRead && <div className="w-2 h-2 rounded-full bg-primary mt-2 shrink-0" />}
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default NotificationDropdown;
