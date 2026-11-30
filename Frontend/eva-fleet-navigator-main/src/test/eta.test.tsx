import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LanguageProvider } from "@/contexts/LanguageProvider";
import { NextStopEta, WorkerEta } from "@/components/eta/EtaBanner";
import { useTripEta } from "@/components/eta/useTripEta";
import { notificationText } from "@/components/notifications";
import { translations } from "@/i18n/translations";
import type { TranslationKey } from "@/contexts/LanguageContext";
import type { TripEtaDto, VehicleLocationDto } from "@/lib/types";

const handlers: Record<string, ((p: unknown) => void)[]> = {};
vi.mock("@/lib/realtime", () => ({
  onRealtime: (event: string, h: (p: unknown) => void) => { (handlers[event] ??= []).push(h); return () => { handlers[event] = handlers[event].filter((x) => x !== h); }; },
  startRealtime: vi.fn(), stopRealtime: vi.fn(), onRealtimeStatus: () => () => undefined, hubSendMessage: vi.fn(),
}));

const eta = (over: Partial<TripEtaDto> = {}, etaSeconds: number | null = 190): TripEtaDto => ({
  tripId: 7, busId: 3, busPlateNumber: "BUS-1", tripStatus: "InProgress", status: "Ok", lastFixAt: new Date().toISOString(), speedKmh: 36, computedAt: new Date().toISOString(), nextStopEmployeeId: 11,
  stops: [{ employeeId: 11, name: "Nour", pickupLocation: "Ahmed Tayseer St", pickupStatus: "Waiting", order: 1, distanceMeters: 1800, etaSeconds }],
  ...over,
});
const wrap = (ui: React.ReactNode) => render(<LanguageProvider>{ui}</LanguageProvider>);

beforeEach(() => localStorage.clear());

describe("worker ETA banner", () => {
  it("shows ~minutes when the ETA can be computed", () => {
    wrap(<WorkerEta eta={eta()} employeeId={11} />);
    expect(screen.getByTestId("worker-eta")).toHaveTextContent("Your bus arrives in ~4 min");
  });
  it("never shows a number when GPS is stale or the bus is stopped: 'Waiting for GPS'", () => {
    const { rerender } = wrap(<WorkerEta eta={eta({ status: "WaitingForGps" }, null)} employeeId={11} />);
    expect(screen.getByTestId("worker-eta")).toHaveTextContent("Waiting for GPS");
    expect(screen.getByTestId("worker-eta").textContent).not.toMatch(/\d/);
    rerender(<LanguageProvider><WorkerEta eta={eta({ status: "Stopped" }, null)} employeeId={11} /></LanguageProvider>);
    expect(screen.getByTestId("worker-eta")).toHaveTextContent("Waiting for GPS");
  });
  it("after pickup says so; before the trip starts shows nothing; under a minute says 'arriving now'", () => {
    const picked = eta();
    picked.stops[0].pickupStatus = "PickedUp";
    const { rerender, container } = wrap(<WorkerEta eta={picked} employeeId={11} />);
    expect(screen.getByTestId("worker-eta")).toHaveTextContent("You were picked up");
    rerender(<LanguageProvider><WorkerEta eta={eta({ status: "NotRunning" }, null)} employeeId={11} /></LanguageProvider>);
    expect(container.textContent).toBe("");
    rerender(<LanguageProvider><WorkerEta eta={eta({}, 40)} employeeId={11} /></LanguageProvider>);
    expect(screen.getByTestId("worker-eta")).toHaveTextContent("Your bus is arriving now");
  });
  it("is translated", () => {
    localStorage.setItem("eva-lang", "ar");
    wrap(<WorkerEta eta={eta()} employeeId={11} />);
    expect(screen.getByTestId("worker-eta")).toHaveTextContent("تصل حافلتك خلال ~4 دقيقة");
  });
});

describe("bus driver: ETA to the next stop", () => {
  it("names the next stop with its ETA, or 'Waiting for GPS'", () => {
    const { rerender } = wrap(<NextStopEta eta={eta()} />);
    expect(screen.getByTestId("next-stop-eta")).toHaveTextContent("Next stop: Nour · Ahmed Tayseer St · ~4 min");
    rerender(<LanguageProvider><NextStopEta eta={eta({ status: "WaitingForGps" }, null)} /></LanguageProvider>);
    expect(screen.getByTestId("next-stop-eta")).toHaveTextContent("Next stop: Nour · Ahmed Tayseer St · Waiting for GPS");
    const done = eta({ nextStopEmployeeId: null });
    done.stops[0].pickupStatus = "PickedUp";
    rerender(<LanguageProvider><NextStopEta eta={done} /></LanguageProvider>);
    expect(screen.getByTestId("next-stop-eta")).toHaveTextContent("All pickups done");
  });
  it("with no GPS fix yet (server names no next stop) shows the first waiting worker, not 'All pickups done'", () => {
    const noFix = eta({ status: "WaitingForGps", lastFixAt: null, speedKmh: null, nextStopEmployeeId: null }, null);
    noFix.stops = [
      { employeeId: 12, name: "Ahmed", pickupLocation: "Makram Ebeid St", pickupStatus: "Waiting", order: 2, distanceMeters: null, etaSeconds: null },
      { employeeId: 10, name: "Mona", pickupLocation: "Abbas El Akkad St", pickupStatus: "PickedUp", order: 0, distanceMeters: null, etaSeconds: null },
      { employeeId: 11, name: "Nour", pickupLocation: "Ahmed Tayseer St", pickupStatus: "Waiting", order: 1, distanceMeters: null, etaSeconds: null },
    ];
    wrap(<NextStopEta eta={noFix} />);
    const banner = screen.getByTestId("next-stop-eta");
    expect(banner).toHaveTextContent("Next stop: Nour · Ahmed Tayseer St · Waiting for GPS");
    expect(banner).not.toHaveTextContent("All pickups done");
  });
});

describe("live updates", () => {
  const fetchMock = vi.fn();
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); });
  afterEach(() => vi.unstubAllGlobals());

  it("refetches the ETA when this bus sends a GPS fix (not for other vehicles)", async () => {
    let n = 0;
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(eta({}, n++ === 0 ? 300 : 120)), { status: 200, headers: { "Content-Type": "application/json" } }));
    const Probe = () => { const q = useTripEta(7, 3); return <WorkerEta eta={q.data} employeeId={11} />; };
    render(<QueryClientProvider client={new QueryClient()}><LanguageProvider><Probe /></LanguageProvider></QueryClientProvider>);
    expect(await screen.findByText("Your bus arrives in ~5 min")).toBeInTheDocument();
    const loc = (vehicleId: number) => ({ vehicleType: "Bus", vehicleId } as VehicleLocationDto);
    act(() => handlers.location.forEach((h) => h(loc(99))));
    await new Promise((r) => setTimeout(r, 50));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    act(() => handlers.location.forEach((h) => h(loc(3))));
    await waitFor(() => expect(screen.getByText("Your bus arrives in ~2 min")).toBeInTheDocument());
    expect(fetchMock.mock.calls[0][0]).toContain("/api/bus-trips/7/eta");
  });
});

describe("approach / arrival notifications", () => {
  const tr = (lang: "en" | "ar") => (k: TranslationKey) => (translations as Record<string, { en: string; ar: string }>)[k]?.[lang] ?? k;
  it("render in both languages, with the minutes when known", () => {
    const n = { title: "x", message: "y", textKey: "busApproaching", textArgs: { plate: "BUS-1", stop: "Ahmed Tayseer St", minutes: "2" } };
    expect(notificationText(n, tr("en"), "en")).toEqual({ title: "Your bus is about 1 km away", message: "Bus BUS-1 is about 1 km from your pickup point (Ahmed Tayseer St), about 2 min." });
    expect(notificationText({ ...n, textArgs: { ...n.textArgs, minutes: null } }, tr("en"), "en").message).toBe("Bus BUS-1 is about 1 km from your pickup point (Ahmed Tayseer St).");
    expect(notificationText(n, tr("ar"), "ar").title).toBe("حافلتك على بعد كيلومتر تقريباً");
    expect(notificationText({ title: "x", message: "y", textKey: "busArrived", textArgs: { plate: "BUS-1", stop: "Ahmed Tayseer St" } }, tr("ar"), "ar").message).toBe("الحافلة BUS-1 عند نقطة استلامك (Ahmed Tayseer St).");
  });
});
