import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLanguage } from "@/contexts/LanguageContext";
import { api, qs } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { NotificationDto, PagedResult } from "@/lib/types";
import DataState, { Pager } from "@/components/common/DataState";
import { notificationText, notificationVisual, useMarkRead } from "./notifications";

/**
 * Recent activity = the signed-in user's latest notifications from the API.
 * With `full`, renders the paginated notification history with filters and actions.
 */
const ActivityFeed = ({ full = false }: { full?: boolean }) => {
  const { t, language } = useLanguage();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const pageSize = full ? 20 : 5;
  const q = useQuery({
    queryKey: ["notifications", "feed", page, pageSize, unreadOnly],
    queryFn: () => api.get<PagedResult<NotificationDto>>(`/api/notifications${qs({ page, pageSize, unreadOnly: unreadOnly || undefined })}`),
    placeholderData: (p) => p,
  });
  const markRead = useMarkRead();
  const remove = useMutation({ mutationFn: (id: number) => api.del(`/api/notifications/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }) });
  const markAll = useMutation({ mutationFn: () => api.post("/api/notifications/read-all"), onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }) });

  return (
    <div className="glass-card p-5">
      <div className="flex items-center justify-between mb-4 gap-2">
        <h3 className="font-display font-semibold">{full ? t("notif.title") : t("activity.title")}</h3>
        {full && (
          <div className="flex items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={unreadOnly} onChange={(e) => { setUnreadOnly(e.target.checked); setPage(1); }} /> {t("notif.unreadOnly")}
            </label>
            <button onClick={() => markAll.mutate()} className="text-primary hover:underline">{t("notif.markall")}</button>
          </div>
        )}
      </div>
      <DataState isLoading={q.isLoading} error={q.error} isEmpty={q.data?.items.length === 0} emptyText={t("notif.empty")} onRetry={() => q.refetch()}>
        <div className="space-y-4">
          {q.data?.items.map((n) => {
            const v = notificationVisual[n.type] ?? notificationVisual.System;
            return (
              <div key={n.id} className={`flex items-start gap-3 ${full ? "p-3 rounded-lg" : ""} ${full && !n.isRead ? "bg-primary/5" : ""}`} onClick={() => !n.isRead && markRead.mutate(n.id)}>
                <div className={`mt-0.5 ${v.color}`}>
                  <v.icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0 cursor-default">
                  <p className={`text-sm ${!n.isRead ? "font-medium" : ""}`}>{notificationText(n, t, language).title}</p>
                  {full && <p className="text-xs text-muted-foreground">{notificationText(n, t, language).message}</p>}
                  <p className="text-xs text-muted-foreground mt-0.5">{timeAgo(n.createdAt, language)}</p>
                </div>
                {full && (
                  <button onClick={(e) => { e.stopPropagation(); remove.mutate(n.id); }} className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground" aria-label={t("common.delete")}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {full && q.data && <Pager page={q.data.page} totalPages={q.data.totalPages} onPage={setPage} />}
      </DataState>
    </div>
  );
};

export default ActivityFeed;
