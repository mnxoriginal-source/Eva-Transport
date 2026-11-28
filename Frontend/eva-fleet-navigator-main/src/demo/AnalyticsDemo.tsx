/**
 * Landing "Advanced analytics": the three numbers the real manager dashboard shows (on-time rate, trips per day,
 * average trip minutes), drawn with recharts from fixed demo numbers. Demo badge, no real data.
 */
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Clock } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

const ON_TIME = [88, 91, 86, 93, 90, 94, 92, 95, 93, 96]; // %, every 3 days over 30 days
const TRIPS = [14, 18, 17, 19, 16, 9, 6]; // Sat..Fri
const AVG_MINUTES = 42;

const axis = { stroke: "hsl(var(--muted-foreground))", fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltipStyle = { background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 };

const AnalyticsDemo = () => {
  const { t, language } = useLanguage();
  const days = t("demo.analytics.days").split(",");
  const onTime = ON_TIME.map((v, i) => ({ x: `${(i + 1) * 3}`, v }));
  const trips = TRIPS.map((v, i) => ({ x: days[i], v }));
  return (
    <div className="relative z-10 rounded-2xl border border-border/30 bg-card/40 p-4 sm:p-6 space-y-4" data-testid="analytics-demo">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-md bg-warning text-[#040707] px-2 py-0.5 text-[11px] font-bold" data-testid="demo-badge">{t("demo.badge")}</span>
        <span className="glass-card px-3 py-1.5 text-sm inline-flex items-center gap-2">
          <Clock className="w-4 h-4 text-primary" /> {t("demo.analytics.avgMinutes")}: <b className="tabular-nums">{AVG_MINUTES}</b> {t("demo.analytics.minutes")}
        </span>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="glass-card p-3">
          <p className="text-xs text-muted-foreground mb-2">{t("demo.analytics.onTime")}</p>
          <div className="h-48" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={onTime} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="x" {...axis} />
                <YAxis domain={[80, 100]} {...axis} tickFormatter={(v) => `${v}%`} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v}%`, t("demo.analytics.onTime")]} labelFormatter={() => ""} />
                <Line type="monotone" dataKey="v" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={false} isAnimationActive />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="glass-card p-3">
          <p className="text-xs text-muted-foreground mb-2">{t("demo.analytics.tripsPerDay")}</p>
          <div className="h-48" dir={language === "ar" ? "rtl" : "ltr"}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trips} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="x" {...axis} interval={0} />
                <YAxis allowDecimals={false} {...axis} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [v, t("demo.analytics.trips")]} cursor={{ fill: "hsl(var(--secondary))" }} />
                <Bar dataKey="v" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsDemo;
