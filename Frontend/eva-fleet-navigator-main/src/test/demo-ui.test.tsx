import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import { LanguageProvider } from "@/contexts/LanguageProvider";
import { QuickMessageDemo, ReportFlowDemo, StatusBroadcastDemo, StopRequestDemo, AlertFeedDemo } from "@/demo/ScriptedDemos";

const wrap = (ui: React.ReactNode) => render(<LanguageProvider>{ui}</LanguageProvider>);
const advance = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });
afterEach(() => vi.useRealTimers());

describe("scripted demos", () => {
  it("worker quick message: tapping 'I will be late' lands on the driver's phone, then the driver replies", async () => {
    wrap(<QuickMessageDemo variant="worker" />);
    expect(screen.getByTestId("demo-badge")).toHaveTextContent("Demo — simulated data");
    expect(screen.queryAllByTestId("demo-chat")).toHaveLength(0);
    await advance(1700 * 2);
    // sent: shown once on each phone (outgoing + incoming) plus a "New" notice on the driver's phone
    expect(screen.getAllByTestId("demo-chat").map((b) => b.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("I will be late")]));
    expect(screen.getByRole("status")).toHaveTextContent("New: I will be late");
    await advance(1700);
    expect(screen.getAllByText("OK, I'll wait two minutes at your stop.")).toHaveLength(2);
  });

  it("stop request is honest: it is a quick message, and says the pickup point does not change", async () => {
    wrap(<StopRequestDemo />);
    expect(screen.getByText(/Your regular pickup point stays the one your administrator set/)).toBeInTheDocument();
    await advance(1700 * 2);
    expect(screen.getAllByText("Please stop here").length).toBeGreaterThanOrEqual(2);
  });

  it("report flow: the report reaches the administrator, who sets In progress and replies; the sender is notified", async () => {
    wrap(<ReportFlowDemo variant="truck" />);
    await advance(1800 * 2);
    expect(screen.getByText("New report: Road blocked on the Ring Road")).toBeInTheDocument();
    await advance(1800 * 2);
    const note = screen.getAllByRole("status").map((x) => x.textContent).join(" ");
    expect(note).toContain("Report In progress: Road blocked on the Ring Road");
    expect(note).toContain("Reply: Thanks. Take the Mehwar instead");
  });

  it("status broadcast: 'Heavy traffic' sets the trip to Delayed and notifies the workers and the administrator", async () => {
    wrap(<StatusBroadcastDemo />);
    await advance(1500 * 4);
    const notices = screen.getAllByText(/Bus trip: Delayed – Heavy Traffic/);
    expect(notices.length).toBe(5);
    expect(screen.getAllByText("Administrator").length).toBeGreaterThan(0);
  });

  it("everything is translated: the Arabic version shows no English", async () => {
    localStorage.setItem("eva-lang", "ar");
    const { container } = wrap(<AlertFeedDemo />);
    await advance(1600 * 5);
    expect(within(container).getByTestId("demo-badge")).toHaveTextContent("عرض توضيحي — بيانات محاكاة");
    expect(container.textContent).not.toMatch(/[A-Za-z]{4,}/); // only codes like "DEL-0142" may stay Latin
  });
});
