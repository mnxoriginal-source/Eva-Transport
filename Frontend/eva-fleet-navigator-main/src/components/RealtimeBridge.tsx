import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { onRealtime } from "@/lib/realtime";
import type { NotificationDto } from "@/lib/types";

/** Keeps React Query caches fresh when the server pushes events over SignalR. */
const RealtimeBridge = () => {
  const qc = useQueryClient();
  useEffect(() => {
    const offs = [
      onRealtime<NotificationDto>("notification", (n) => {
        qc.invalidateQueries({ queryKey: ["notifications"] });
        // Message notifications are visible in the chat itself; announce the rest.
        if (n.type !== "Message") toast(n.title, { description: n.message });
        if (n.type === "Trip" || n.type === "Assignment") {
          qc.invalidateQueries({ queryKey: ["dashboard"] });
          qc.invalidateQueries({ queryKey: ["bus-trips"] });
          qc.invalidateQueries({ queryKey: ["truck-trips"] });
          qc.invalidateQueries({ queryKey: ["map"] });
        }
        if (n.type === "Report" || n.type === "ReportUpdate" || n.type === "Vehicle") qc.invalidateQueries({ queryKey: ["reports"] });
      }),
      onRealtime("message", () => qc.invalidateQueries({ queryKey: ["conversations"] })),
    ];
    return () => offs.forEach((off) => off());
  }, [qc]);
  return null;
};

export default RealtimeBridge;
