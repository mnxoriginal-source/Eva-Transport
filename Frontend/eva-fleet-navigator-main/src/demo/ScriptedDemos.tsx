/**
 * Small scripted demos in phone frames: the action on one side and where it lands on the other (driver, worker or
 * administrator). They loop, pause off-screen / in a hidden tab, and show the final state for reduced motion.
 * Everything is simulated (Demo badge); the texts are the app's own where they exist (quick messages, report types).
 */
import { ReactNode, RefObject, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Bell, Check, CheckCheck, Clock, MapPin, MessageSquare, Pause, Play, Send, TrafficCone, Wrench, XCircle } from "lucide-react";
import { TranslationKey, useLanguage } from "@/contexts/LanguageContext";
import { prefersReducedMotion } from "./useSimulatedVehicle";

/** Steps 0..count-1 advancing every `stepMs`, looping; paused off-screen, in a hidden tab, or by the user. */
const useScript = (count: number, stepMs: number, ref: RefObject<HTMLElement>) => {
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [step, setStep] = useState(reduced ? count - 1 : 0);
  const [playing, setPlaying] = useState(!reduced);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  useEffect(() => {
    if (!playing || !visible) return;
    const h = setInterval(() => { if (document.visibilityState !== "hidden") setStep((s) => (s + 1) % count); }, stepMs);
    return () => clearInterval(h);
  }, [playing, visible, count, stepMs]);
  return { step, playing, toggle: () => setPlaying((p) => !p) };
};

const Badge = () => {
  const { t } = useLanguage();
  return <span className="rounded-md bg-warning text-[#040707] px-2 py-0.5 text-[11px] font-bold" data-testid="demo-badge">{t("demo.badge")}</span>;
};

const Frame = ({ children, playing, toggle }: { children: ReactNode; playing: boolean; toggle: () => void }) => {
  const { t } = useLanguage();
  return (
    <div className="relative z-10 rounded-2xl border border-border/30 bg-card/40 p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <Badge />
        <button type="button" onClick={toggle} className="h-8 w-8 rounded-lg border border-border/60 bg-card/90 hover:bg-secondary flex items-center justify-center"
          aria-label={playing ? t("demo.pause") : t("demo.play")} title={playing ? t("demo.pause") : t("demo.play")}>
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
      </div>
      {children}
    </div>
  );
};

const Phone = ({ title, children, wide = false }: { title: string; children: ReactNode; wide?: boolean }) => (
  <div className={`mx-auto w-full ${wide ? "max-w-md" : "max-w-[19rem]"} rounded-[1.6rem] border-4 border-foreground/15 bg-background shadow-xl overflow-hidden`}>
    <div className="h-5 flex justify-center items-center"><div className="w-16 h-1.5 rounded-full bg-foreground/15" /></div>
    <div className="px-3 pb-2 text-xs font-semibold border-b border-border/50">{title}</div>
    <div className="p-3 min-h-[17rem] space-y-2 text-xs">{children}</div>
  </div>
);

const Bubble = ({ mine, who, children }: { mine: boolean; who?: string; children: ReactNode }) => (
  <motion.div initial={{ opacity: 0, y: 8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
    className={`max-w-[85%] rounded-2xl px-3 py-2 ${mine ? "ms-auto bg-primary text-primary-foreground rounded-ee-sm" : "bg-secondary rounded-es-sm"}`} data-testid="demo-chat">
    {who && !mine && <p className="font-semibold text-[11px] text-primary">{who}</p>}
    <p>{children}</p>
    {mine && <CheckCheck className="w-3 h-3 ms-auto opacity-70" />}
  </motion.div>
);

const Toast = ({ children }: { children: ReactNode }) => (
  <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status"
    className="rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 flex items-start gap-2">
    <Bell className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" /><span>{children}</span>
  </motion.div>
);

const Pair = ({ left, right }: { left: ReactNode; right: ReactNode }) => (
  <div className="grid gap-4 md:grid-cols-2 items-start">{left}{right}</div>
);

// ───────────────────────── Quick messages / chats ─────────────────────────

const quickButtons: { key: TranslationKey; Icon: typeof Clock }[] = [
  { key: "qm.late", Icon: Clock }, { key: "qm.absent", Icon: XCircle }, { key: "qm.stop", Icon: MapPin }, { key: "qm.issue", Icon: AlertTriangle },
];

interface ChatLine { from: "left" | "right"; key: TranslationKey; at: number }

const ChatPair = ({ leftTitle, rightTitle, lines, steps, quick, note }: { leftTitle: TranslationKey; rightTitle: TranslationKey; lines: ChatLine[]; steps: number; quick?: { key: TranslationKey; tapAt: number }; note?: TranslationKey }) => {
  const { t } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const { step, playing, toggle } = useScript(steps, 1700, ref);
  const shown = lines.filter((l) => l.at <= step);
  const side = (me: "left" | "right") => shown.map((l, i) => (
    <Bubble key={`${me}-${i}`} mine={l.from === me} who={t(l.from === "left" ? leftTitle : rightTitle).split(" · ")[0]}>{t(l.key)}</Bubble>
  ));
  return (
    <div ref={ref}>
      <Frame playing={playing} toggle={toggle}>
        <Pair
          left={<Phone title={t(leftTitle)}>
            {quick && (
              <div className="grid grid-cols-2 gap-1.5 mb-2">
                {quickButtons.map(({ key, Icon }) => {
                  const active = key === quick.key && step >= quick.tapAt && step < quick.tapAt + 2;
                  return (
                    <span key={key} className={`rounded-lg px-2 py-1.5 flex items-center gap-1 border transition-colors ${active ? "bg-primary text-primary-foreground border-primary" : "border-border/60"}`}>
                      <Icon className="w-3 h-3" /> {t(key)}
                    </span>
                  );
                })}
              </div>
            )}
            {side("left")}
          </Phone>}
          right={<Phone title={`${t(rightTitle)} · ${t("demo.phone.messages")}`}>
            <AnimatePresence>
              {shown.length > 0 && shown[shown.length - 1].from === "left" && step === shown[shown.length - 1].at && (
                <Toast key={step}>{t("demo.phone.new")}: {t(shown[shown.length - 1].key)}</Toast>
              )}
            </AnimatePresence>
            {side("right")}
          </Phone>}
        />
        {note && <p className="mt-4 text-xs text-muted-foreground">{t(note)}</p>}
      </Frame>
    </div>
  );
};

export const QuickMessageDemo = ({ variant = "worker" }: { variant?: "worker" | "driver" | "truck" }) => {
  if (variant === "worker") return (
    <ChatPair leftTitle="demo.phone.worker" rightTitle="demo.phone.busDriver" steps={6} quick={{ key: "qm.late", tapAt: 1 }}
      lines={[{ from: "left", key: "qm.late", at: 2 }, { from: "right", key: "demo.chat.driverReplyLate", at: 3 }]} />
  );
  if (variant === "driver") return (
    <ChatPair leftTitle="demo.phone.busDriver" rightTitle="demo.phone.admin" steps={7}
      lines={[{ from: "left", key: "demo.chat.driverToAdmin", at: 1 }, { from: "right", key: "demo.chat.adminToDriver", at: 2 }, { from: "left", key: "demo.chat.driverAck", at: 3 }]} />
  );
  return (
    <ChatPair leftTitle="demo.phone.truckDriver" rightTitle="demo.phone.admin" steps={7}
      lines={[{ from: "left", key: "demo.chat.truckToAdmin", at: 1 }, { from: "right", key: "demo.chat.adminToTruck", at: 2 }, { from: "left", key: "demo.chat.truckAck", at: 3 }]} />
  );
};

export const StopRequestDemo = () => (
  <ChatPair leftTitle="demo.phone.workerAhmed" rightTitle="demo.phone.busDriver" steps={5} quick={{ key: "qm.stop", tapAt: 1 }}
    lines={[{ from: "left", key: "qm.stop", at: 2 }]} note="demo.stopRequest.note" />
);

// ───────────────────────── Report flow ─────────────────────────

export const ReportFlowDemo = ({ variant = "worker" }: { variant?: "worker" | "truck" }) => {
  const { t } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const { step, playing, toggle } = useScript(7, 1800, ref);
  const truck = variant === "truck";
  const title = t(truck ? "demo.report.truckTitle" : "demo.report.workerTitle");
  const type = t(truck ? "reportType.Incident" : "reportType.Operational");
  const status: TranslationKey = step >= 3 ? "reportStatus.InProgress" : "reportStatus.Open";
  const field = (label: TranslationKey, value: string, show: boolean) => (
    <div><p className="text-[10px] uppercase text-muted-foreground">{t(label)}</p>
      <p className={`rounded-lg border border-border/60 px-2 py-1.5 min-h-[1.9rem] ${show ? "" : "text-transparent"}`}>{value}</p></div>
  );
  return (
    <div ref={ref}>
      <Frame playing={playing} toggle={toggle}>
        <Pair
          left={<Phone title={t(truck ? "demo.phone.truckDriver" : "demo.phone.worker")}>
            <p className="font-semibold">{t("demo.report.title")}</p>
            {field("demo.report.type", type, step >= 0)}
            {field("demo.report.subject", title, step >= 1)}
            <p className="text-muted-foreground">{step >= 1 ? t(truck ? "demo.report.truckDesc" : "demo.report.workerDesc") : ""}</p>
            <span className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold ${step >= 2 ? "bg-success/15 text-success" : "bg-primary text-primary-foreground"}`}>
              {step >= 2 ? <><Check className="w-3.5 h-3.5" /> {t("demo.report.sent")} · {t(status)}</> : <><Send className="w-3.5 h-3.5" /> {t("demo.report.send")}</>}
            </span>
            <AnimatePresence>
              {step >= 4 && (
                <Toast key="upd">
                  {t("demo.report.update").replace("{status}", t("reportStatus.InProgress")).replace("{title}", title)}
                  <span className="block mt-1 text-muted-foreground">{t("demo.report.reply")}: {t(truck ? "demo.report.truckReply" : "demo.report.workerReply")}</span>
                </Toast>
              )}
            </AnimatePresence>
          </Phone>}
          right={<Phone title={t("demo.report.adminList")} wide>
            <AnimatePresence>{step === 2 && <Toast key="new">{t("demo.report.newToast").replace("{title}", title)}</Toast>}</AnimatePresence>
            <ul className="space-y-1.5">
              {step >= 2 && (
                <motion.li initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} className="rounded-lg border border-primary/40 bg-primary/5 p-2">
                  <p className="font-semibold">{title}</p>
                  <p className="text-muted-foreground">{type} · {t(truck ? "demo.phone.truckDriver" : "demo.phone.worker")}</p>
                  <p className="mt-1"><span className={`rounded-full px-2 py-0.5 ${step >= 3 ? "bg-primary/15 text-primary" : "bg-warning/15 text-warning"}`}>{t(status)}</span></p>
                  {step >= 3 && <p className="mt-1 text-muted-foreground">{t("demo.report.reply")}: {t(truck ? "demo.report.truckReply" : "demo.report.workerReply")}</p>}
                </motion.li>
              )}
              <li className="rounded-lg border border-border/50 p-2 opacity-70">
                <p className="font-semibold">{t("demo.report.olderOne")}</p>
                <p className="text-muted-foreground">{t("reportType.BusMaintenance")} · <span>{t("reportStatus.Resolved")}</span></p>
              </li>
            </ul>
          </Phone>}
        />
      </Frame>
    </div>
  );
};

// ───────────────────────── Status broadcast ─────────────────────────

export const StatusBroadcastDemo = () => {
  const { t } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const { step, playing, toggle } = useScript(7, 1500, ref);
  const names = t("demo.worker.names").split(",");
  const recipients = [names[0], names[1], names[4], names[5], t("demo.phone.admin")];
  const buttons: { key: TranslationKey; Icon: typeof Clock }[] = [{ key: "bus.traffic", Icon: TrafficCone }, { key: "bus.blocked", Icon: AlertTriangle }, { key: "bus.breakdown", Icon: Wrench }];
  return (
    <div ref={ref}>
      <Frame playing={playing} toggle={toggle}>
        <Pair
          left={<Phone title={`${t("demo.phone.busDriver")} · ${t("demo.status.title")}`}>
            <p className="text-muted-foreground">{t("field.status")}: <b className={step >= 2 ? "text-warning" : "text-primary"}>{t(step >= 2 ? "tripStatus.Delayed" : "tripStatus.InProgress")}</b></p>
            <div className="grid gap-1.5">
              {buttons.map(({ key, Icon }) => (
                <span key={key} className={`rounded-lg px-3 py-2 flex items-center gap-2 border transition-colors ${key === "bus.traffic" && step >= 1 && step < 3 ? "bg-warning text-[#040707] border-warning" : "border-border/60"}`}>
                  <Icon className="w-4 h-4" /> {t(key)}
                </span>
              ))}
            </div>
          </Phone>}
          right={<Phone title={t("demo.status.workersOnTrip")} wide>
            <p className="text-muted-foreground">{t("demo.status.sentTo")}:</p>
            <ul className="space-y-1.5">
              {recipients.map((r, i) => step >= 2 + Math.floor(i / 2) && (
                <motion.li key={r} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} className="rounded-lg bg-secondary/70 p-2 flex items-start gap-2">
                  <Bell className="w-3.5 h-3.5 text-warning mt-0.5" />
                  <div><p className="font-semibold">{r}</p><p className="text-muted-foreground">{t("demo.status.notice").replace("{note}", t("bus.traffic"))}</p></div>
                </motion.li>
              ))}
            </ul>
          </Phone>}
        />
      </Frame>
    </div>
  );
};

// ───────────────────────── Notification feed (landing "Instant alerts") ─────────────────────────

export const AlertFeedDemo = () => {
  const { t } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const items: { key: TranslationKey; Icon: typeof Clock; color: string }[] = [
    { key: "demo.alerts.message", Icon: MessageSquare, color: "text-primary" },
    { key: "demo.alerts.delayed", Icon: Clock, color: "text-warning" },
    { key: "demo.alerts.pickup", Icon: XCircle, color: "text-destructive" },
    { key: "demo.alerts.report", Icon: AlertTriangle, color: "text-destructive" },
    { key: "demo.alerts.delivered", Icon: CheckCheck, color: "text-success" },
  ];
  const { step, playing, toggle } = useScript(items.length + 2, 1600, ref);
  return (
    <div ref={ref}>
      <Frame playing={playing} toggle={toggle}>
        <Phone title={t("demo.alerts.feed")} wide>
          <ul className="space-y-1.5">
            <AnimatePresence initial={false}>
              {items.slice(0, Math.min(items.length, step + 1)).reverse().map(({ key, Icon, color }, i) => (
                <motion.li key={key} layout initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className={`rounded-lg p-2 flex items-start gap-2 ${i === 0 ? "bg-primary/10 border border-primary/30" : "bg-secondary/60"}`}>
                  <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${color}`} /> <span>{t(key)}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </Phone>
      </Frame>
    </div>
  );
};
