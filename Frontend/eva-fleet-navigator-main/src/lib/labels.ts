import type { TranslationKey } from "@/contexts/LanguageContext";
import type { PickupStatus } from "@/lib/types";

/** Translation key of a worker's pickup status. */
export const pickupStatusKey: Record<PickupStatus, TranslationKey> = { Waiting: "trips.waiting", PickedUp: "trips.pickedUp", Absent: "trips.absent", DroppedOff: "trips.droppedOff" };
