import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MemoryRouter } from "react-router-dom";
import { notificationText } from "@/components/notifications";
import { translations } from "@/i18n/translations";
import type { TranslationKey } from "@/contexts/LanguageContext";
import { LanguageProvider } from "@/contexts/LanguageProvider";
import NotFound from "@/pages/NotFound";

const tr = (lang: "en" | "ar") => (k: TranslationKey) => (translations as Record<string, { en: string; ar: string }>)[k]?.[lang] ?? k;

describe("server notifications are shown in the reader's language", () => {
  const delayed = { title: "Bus trip #12: Delayed", message: "Bus BUS-1 trip status is now Delayed. Note: Heavy traffic",
    textKey: "busTripStatus", textArgs: { id: "12", plate: "BUS-1", tripStatus: "Delayed", note: "Heavy traffic" } };

  it("Arabic: the template is translated and statuses too; the driver's own note stays as written", () => {
    const x = notificationText(delayed, tr("ar"), "ar");
    expect(x.title).toBe("رحلة الحافلة رقم 12: متأخرة");
    expect(x.message).toBe("حالة رحلة الحافلة BUS-1 الآن: متأخرة. ملاحظة: Heavy traffic");
    expect(x.title + x.message).not.toMatch(/Delayed|Bus trip/);
  });

  it("English matches the server text; report type, priority, pickup status and times are translated", () => {
    expect(notificationText(delayed, tr("en"), "en")).toEqual({ title: "Bus trip #12: Delayed", message: "Bus BUS-1 trip status is now Delayed. Note: Heavy traffic" });
    const rep = notificationText({ title: "x", message: "y", textKey: "reportNew", textArgs: { title: "Brake noise", reportType: "BusMaintenance", priority: "High" } }, tr("ar"), "ar");
    expect(rep.title).toBe("بلاغ جديد: Brake noise");
    expect(rep.message).not.toMatch(/BusMaintenance|High/);
    const pick = notificationText({ title: "x", message: "y", textKey: "pickupUpdate", textArgs: { plate: "BUS-1", pickupStatus: "PickedUp" } }, tr("en"), "en");
    expect(pick.message).toBe("Your pickup status for bus BUS-1 is now Picked up.");
    const assigned = notificationText({ title: "x", message: "y", textKey: "transportAssigned", textArgs: { id: "3", plate: "BUS-1", start: "2026-11-28T06:30:00.0000000Z" } }, tr("en"), "en");
    expect(assigned.message).toMatch(/^You are on bus BUS-1 \(trip #3\) starting .*2026/);
    expect(assigned.message).not.toContain("T06:30");
    const noDest = notificationText({ title: "x", message: "y", textKey: "deliveryStatusSet", textArgs: { id: "4", destination: null, tripStatus: "Completed" } }, tr("ar"), "ar");
    expect(noDest.message).toContain("الوجهة");
  });

  it("every server template has EN + AR title and message; broadcasts and older notifications keep their text", () => {
    const keys = ["reportNew", "reportAssignedToYou", "reportAssigned", "reportStatus", "reportComment", "maintenanceRequested", "messageNew", "busTripStatus", "pickupUpdate",
      "busTripAssigned", "busTripUpdated", "transportAssigned", "transportUpdated", "deliveryStatus", "deliveryStatusSet", "deliveryAssigned", "deliveryUpdated", "accountActivated", "busApproaching", "busArrived"];
    // the same keys the backend uses (Services/*.cs: NotificationText.Of("…"))
    const backend = ["ReportService.cs", "MessagingService.cs", "TripService.cs", "UserService.cs", "EtaService.cs"]
      .map((f) => readFileSync(resolve(__dirname, "../../../../Backend/Eva_Transport_API/Services", f), "utf8")).join("\n");
    const used = new Set([...backend.matchAll(/NotificationText\.Of\((?:isNew \? )?"(\w+)"(?: : "(\w+)")?/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean));
    for (const k of ["deliveryAssigned", "deliveryUpdated"]) used.add(k); // chosen with a verb in NotifyDriverAsync
    expect([...used].sort()).toEqual([...keys].sort());
    const t = translations as Record<string, { en: string; ar: string }>;
    for (const k of keys) for (const part of ["title", "message"]) { expect(t[`nt.${k}.${part}`]?.en).toBeTruthy(); expect(t[`nt.${k}.${part}`]?.ar).toBeTruthy(); }
    expect(notificationText({ title: "Holiday", message: "No trips on Friday", textKey: null, textArgs: null }, tr("ar"), "ar")).toEqual({ title: "Holiday", message: "No trips on Friday" });
    expect(notificationText({ title: "Old", message: "Text", textKey: "somethingUnknown", textArgs: {} }, tr("ar"), "ar")).toEqual({ title: "Old", message: "Text" });
  });
});

describe("light theme contrast (computed from index.css)", () => {
  const css = readFileSync(resolve(__dirname, "../index.css"), "utf8");
  const light = css.slice(css.indexOf(".light {"), css.indexOf("}", css.indexOf(".light {")));
  const v = (name: string) => { const m = light.match(new RegExp(`--${name}:\\s*([\\d.]+)\\s+([\\d.]+)%\\s+([\\d.]+)%`)); if (!m) throw new Error(name); return m.slice(1).map(Number) as [number, number, number]; };
  const rgb = ([h, s, l]: [number, number, number]) => { s /= 100; l /= 100; const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return [0, 8, 4].map((n) => 255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))); };
  const lum = (c: number[]) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a: string, b: string) => { const x = lum(rgb(v(a))), y = lum(rgb(v(b))); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  it("coloured text is readable on the page and on cards (≥ 4.5:1), and text on the yellow is dark (≥ 4.5:1)", () => {
    for (const text of ["primary-text", "warning-text", "success-text", "destructive-text"])
      for (const bg of ["background", "card"]) expect(ratio(text, bg), `${text} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(ratio("primary-foreground", "primary")).toBeGreaterThanOrEqual(4.5);
    expect(css).toMatch(/\.light \.text-primary[^{]*\{ color: hsl\(var\(--primary-text\)\); \}/);
    // one invalid selector makes the browser drop the whole rule: the variant colons must be escaped
    // (jsdom does not reject ".hover:text-primary", so check the text itself)
    const overrides = css.slice(css.indexOf("/* ── Light theme: text in the brand"));
    expect(overrides).toContain(".light .hover\\:text-primary:hover");
    expect(overrides).toContain(".group-hover\\:text-primary");
    expect(overrides).not.toMatch(/\.(hover|group-hover):text-primary/);
  });
});

describe("404 page", () => {
  it("no longer logs an error for a mistyped address", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<LanguageProvider><MemoryRouter initialEntries={["/nope"]}><NotFound /></MemoryRouter></LanguageProvider>);
    expect(screen.getByText("404")).toBeInTheDocument();
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });
});
