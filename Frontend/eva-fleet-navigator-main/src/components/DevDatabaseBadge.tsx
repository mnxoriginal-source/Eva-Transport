import { useQuery } from "@tanstack/react-query";
import { Database } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { api } from "@/lib/api";
import type { DatabaseInfoDto } from "@/lib/types";

/** Small header badge shown only while the API runs on the test database (Eva_Transport_API_Dev). */
const DevDatabaseBadge = () => {
  const { t } = useLanguage();
  const q = useQuery({ queryKey: ["database-info"], queryFn: () => api.get<DatabaseInfoDto>("/api/dashboard/database"), staleTime: Infinity, retry: false });
  if (!q.data?.isDevDatabase) return null;
  return (
    <span data-testid="dev-db-badge" title={t("dev.badgeHint")} aria-label={t("dev.badgeHint")}
      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold tracking-wider uppercase bg-warning/15 text-warning border border-warning/40 whitespace-nowrap">
      <Database className="w-3 h-3 shrink-0" /> <span className="hidden sm:inline">{t("dev.badge")}</span><span className="sm:hidden">{t("dev.badgeShort")}</span>
    </span>
  );
};

export default DevDatabaseBadge;
