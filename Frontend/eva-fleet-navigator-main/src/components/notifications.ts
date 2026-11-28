import { Bus, AlertTriangle, CheckCircle, User, MessageSquare, Wrench, Megaphone } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { NotificationType } from "@/lib/types";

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
