import type { TranslationKey } from "@/contexts/LanguageContext";
import type { AppRole } from "@/contexts/AuthContext";

/** Translation key for the display name of a signed-in user's role. */
export const roleLabelKey: Record<AppRole, TranslationKey> = {
  admin: "role.administrator",
  "bus-driver": "role.bus",
  "truck-driver": "role.truck",
  worker: "role.employee",
};
