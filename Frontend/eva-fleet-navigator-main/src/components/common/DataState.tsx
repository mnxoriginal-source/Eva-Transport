import { ReactNode } from "react";
import { AlertCircle, Inbox, Loader2, RefreshCw } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { errorMessage } from "@/lib/api";

interface Props {
  isLoading: boolean;
  error: unknown;
  isEmpty?: boolean;
  onRetry?: () => void;
  emptyText?: string;
  children: ReactNode;
}

/** Uniform loading / error / empty handling for server data. */
const DataState = ({ isLoading, error, isEmpty, onRetry, emptyText, children }: Props) => {
  const { t } = useLanguage();
  if (isLoading)
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground" role="status">
        <Loader2 className="w-4 h-4 animate-spin" /> {t("common.loading")}
      </div>
    );
  if (error)
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-sm" role="alert">
        <div className="flex items-center gap-2 text-destructive">
          <AlertCircle className="w-4 h-4" /> {errorMessage(error) || t("common.error")}
        </div>
        {onRetry && (
          <button onClick={onRetry} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-xs">
            <RefreshCw className="w-3 h-3" /> {t("common.retry")}
          </button>
        )}
      </div>
    );
  if (isEmpty)
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-sm text-muted-foreground">
        <Inbox className="w-6 h-6" /> {emptyText ?? t("common.empty")}
      </div>
    );
  return <>{children}</>;
};

export default DataState;

export const Pager = ({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (p: number) => void }) => {
  const { t } = useLanguage();
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 pt-4 text-xs">
      <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="px-3 py-1.5 rounded-lg bg-secondary disabled:opacity-40">
        {t("common.previous")}
      </button>
      <span className="text-muted-foreground">
        {t("common.page")} {page} {t("common.of")} {totalPages}
      </span>
      <button disabled={page >= totalPages} onClick={() => onPage(page + 1)} className="px-3 py-1.5 rounded-lg bg-secondary disabled:opacity-40">
        {t("common.next")}
      </button>
    </div>
  );
};

const tone: Record<string, string> = {
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-destructive/10 text-destructive",
  primary: "bg-primary/10 text-primary",
  muted: "bg-muted text-muted-foreground",
};

export const Badge = ({ children, variant = "muted" }: { children: ReactNode; variant?: keyof typeof tone }) => (
  <span className={`inline-flex items-center text-xs px-3 py-1 rounded-full font-medium whitespace-nowrap ${tone[variant]}`}>{children}</span>
);

export const statusVariant = (s: string | null | undefined): keyof typeof tone => {
  switch (s) {
    case "Completed":
    case "Resolved":
    case "Closed":
    case "PickedUp":
    case "DroppedOff":
      return "success";
    case "Delayed":
    case "High":
    case "UnderReview":
    case "Pending":
      return "warning";
    case "Cancelled":
    case "Rejected":
    case "Critical":
    case "Absent":
      return "danger";
    case "InProgress":
    case "Assigned":
    case "Open":
    case "Scheduled":
    case "Waiting":
      return "primary";
    default:
      return "muted";
  }
};

export const inputClass =
  "w-full bg-secondary/50 border border-border rounded-xl px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all disabled:opacity-60";
