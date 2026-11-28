import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { onRealtime } from "@/lib/realtime";
import type { TripEtaDto, VehicleLocationDto } from "@/lib/types";

/**
 * Live ETA of a bus trip: refetched whenever the bus sends a GPS fix (SignalR "location") and every 20 s,
 * so "Waiting for GPS" also appears on its own when the fixes stop.
 */
export const useTripEta = (tripId: number | null | undefined, busId: number | null | undefined) => {
  const qc = useQueryClient();
  useEffect(() => {
    if (!tripId || !busId) return;
    return onRealtime<VehicleLocationDto>("location", (l) => {
      if (l.vehicleType === "Bus" && l.vehicleId === busId) qc.invalidateQueries({ queryKey: ["eta", tripId] });
    });
  }, [tripId, busId, qc]);
  return useQuery({
    queryKey: ["eta", tripId],
    queryFn: () => api.get<TripEtaDto>(`/api/bus-trips/${tripId}/eta`),
    enabled: !!tripId,
    refetchInterval: 20_000,
  });
};

/** "~X min" (at least 1). */
export const etaMinutes = (seconds: number) => Math.max(1, Math.ceil(seconds / 60));
