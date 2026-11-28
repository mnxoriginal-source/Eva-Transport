/**
 * Lazily loaded demos: Leaflet and the route data are only downloaded when a demo is shown, never with the landing
 * page. The skeleton has the same size as the demo, so nothing shifts when the map arrives.
 */
import { Suspense, lazy } from "react";
import { Loader2 } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

const ArrivalDemo = lazy(() => import("./ArrivalDemo"));

const DemoSkeleton = () => {
  const { t } = useLanguage();
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_15rem]" aria-busy="true">
      <div className="h-[340px] sm:h-[440px] rounded-2xl border border-border/30 bg-card/50 animate-pulse flex items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin me-2" /> {t("demo.loadingMap")}
      </div>
      <div className="hidden lg:block h-[280px] rounded-xl border border-border/30 bg-card/50 animate-pulse" />
    </div>
  );
};

export const LazyArrivalDemo = ({ showTimeline }: { showTimeline?: boolean }) => (
  <Suspense fallback={<DemoSkeleton />}>
    <ArrivalDemo showTimeline={showTimeline} />
  </Suspense>
);
