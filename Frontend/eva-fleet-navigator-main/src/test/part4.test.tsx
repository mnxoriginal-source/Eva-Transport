import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/contexts/AuthProvider";
import { LanguageProvider } from "@/contexts/LanguageProvider";
import { useLanguage } from "@/contexts/LanguageContext";
import { ThemeProvider } from "@/contexts/ThemeProvider";
import { TripsPanel } from "@/components/admin/ManagementPanels";
import LocationSharing from "@/components/LocationSharing";
import LiveMap from "@/components/LiveMap";
import { addLivePoint, mergeLiveTrails } from "@/components/map/liveTrail";
import { session } from "@/lib/api";
import type { RouteDto, VehicleDto, VehicleLocationDto } from "@/lib/types";

vi.mock("@/lib/realtime", () => ({
  startRealtime: vi.fn(), stopRealtime: vi.fn(), onRealtime: () => () => undefined, onRealtimeStatus: () => () => undefined, hubSendMessage: vi.fn(),
}));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const page = <T,>(items: T[]) => ({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1 });
const admin = { id: "a1", fullName: "Admin", email: "admin@eva.test", role: "Admin", isActive: true, companyId: null, companyName: null, employeeId: null, busDriverId: null, truckDriverId: null, phoneNumber: null, createdAt: "", lastLoginAt: null, mustChangePassword: false };
const wrap = (ui: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ThemeProvider><LanguageProvider><AuthProvider><MemoryRouter>{ui}</MemoryRouter></AuthProvider></LanguageProvider></ThemeProvider>
  </QueryClientProvider>
);
const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); session.set(null); localStorage.clear(); });
afterEach(() => vi.unstubAllGlobals());

const loc = (lat: number, at: string, tripId: number | null = 7): VehicleLocationDto => ({
  vehicleType: "Bus", vehicleId: 3, plateNumber: "BUS-1", companyId: 1, latitude: lat, longitude: 31.3, speedKmh: 30, heading: 10, accuracyMeters: 5, recordedAt: at, tripId, tripStatus: "InProgress",
});

describe("4.2 live trail", () => {
  it("live points extend the trip's actual path at once, in order, without duplicates", () => {
    let trails = addLivePoint({}, loc(30.01, "2026-11-28T08:00:10Z"));
    trails = addLivePoint(trails, loc(30.02, "2026-11-28T08:00:20Z"));
    trails = addLivePoint(trails, loc(30.015, "2026-11-28T08:00:15Z")); // out of order: ignored
    trails = addLivePoint(trails, loc(30.03, "2026-11-28T08:00:30Z", null)); // no trip: ignored
    expect(trails["Bus-7"].map((p) => p.latitude)).toEqual([30.01, 30.02]);

    const route: RouteDto = { vehicleType: "Bus", tripId: 7, status: "InProgress", plannedPath: [], pickups: [],
      actualPath: [{ latitude: 30.0, longitude: 31.3, speedKmh: 20, recordedAt: "2026-11-28T08:00:15Z" }] };
    const [merged] = mergeLiveTrails([route], trails);
    // the server already has 08:00:15, so only the newer live point is appended
    expect(merged.actualPath.map((p) => p.latitude)).toEqual([30.0, 30.02]);
    expect(mergeLiveTrails([{ ...route, tripId: 8 }], trails)[0].actualPath).toHaveLength(1);
  });
});

describe("4.5 Arabic is right-to-left", () => {
  const Switch = () => { const { setLanguage, dir } = useLanguage(); return <><span data-testid="dir">{dir}</span><button onClick={() => setLanguage("ar")}>ar</button><button onClick={() => setLanguage("en")}>en</button></>; };
  it("switching to Arabic sets dir=rtl and lang=ar on <html>; English switches back", () => {
    render(<LanguageProvider><Switch /></LanguageProvider>);
    expect(document.documentElement.dir).toBe("ltr");
    fireEvent.click(screen.getByText("ar"));
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("ar");
    expect(screen.getByTestId("dir")).toHaveTextContent("rtl");
    fireEvent.click(screen.getByText("en"));
    expect(document.documentElement.dir).toBe("ltr");
    expect(document.documentElement.lang).toBe("en");
  });
});

describe("4.6 searchable selects in the trip form", () => {
  it("typing searches the API (search=, 20 per page) and the chosen value stays visible", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith("/api/auth/refresh")) return json(200, { accessToken: "t", expiresAt: new Date(Date.now() + 600_000).toISOString(), user: admin });
      if (url.includes("/api/companies")) return json(200, page([{ id: 7, name: "Eva Co" }]));
      if (url.includes("/api/buses")) {
        const q = new URL(url, "http://x").searchParams;
        const all = [{ id: 1, plateNumber: "BUS-100", capacity: 30, drivers: [] }, { id: 2, plateNumber: "BUS-205", capacity: 30, drivers: [] }];
        return json(200, page(all.filter((b) => !q.get("search") || b.plateNumber.includes(q.get("search")!))));
      }
      return json(200, page([]));
    });
    render(wrap(<TripsPanel />));
    fireEvent.click(await screen.findByRole("button", { name: "Add" }));
    await waitFor(() => expect(within(document.getElementById("f-companyId") as HTMLElement).getByText("Eva Co")).toBeInTheDocument());
    fireEvent.change(document.getElementById("f-companyId")!, { target: { value: "7" } });
    const bus = () => document.getElementById("f-busId") as HTMLSelectElement;
    await waitFor(() => expect([...bus().options].map((o) => o.text)).toContain("BUS-205 (30) · no driver"));
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/api/buses") && String(u).includes("pageSize=20"))).toBe(true);
    fireEvent.change(bus(), { target: { value: "1" } });

    fireEvent.change(screen.getByRole("searchbox", { name: /Bus – Search/ }), { target: { value: "205" } });
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/api/buses") && String(u).includes("search=205"))).toBe(true));
    await waitFor(() => expect([...bus().options].map((o) => o.text)).toEqual(["—", "BUS-100 (30) · no driver", "BUS-205 (30) · no driver"]));
    expect(bus().value).toBe("1"); // still chosen although the search only returned BUS-205
  });
});

describe("4.9 GPS sharing keeps the screen on and warns the driver", () => {
  it("while sharing: 'keep this page open' + a screen wake lock, released when sharing stops", async () => {
    const release = vi.fn(async () => undefined);
    const request = vi.fn(async () => ({ release, addEventListener: vi.fn() }));
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true }); // GPS needs HTTPS / localhost
    Object.defineProperty(navigator, "geolocation", { value: { watchPosition: vi.fn(() => 1), clearWatch: vi.fn() }, configurable: true });
    const bus = { id: 3, vehicleType: "Bus", plateNumber: "BUS-1" } as unknown as VehicleDto;
    render(<LanguageProvider><LocationSharing vehicles={[bus]} /></LanguageProvider>);
    expect(screen.queryByTestId("gps-keep-open")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Start sharing|Share/i }));
    expect(await screen.findByTestId("gps-keep-open")).toHaveTextContent("Keep this page open while driving");
    await waitFor(() => expect(request).toHaveBeenCalledWith("screen"));
    expect(await screen.findByText("The screen is kept on while sharing.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Stop/i }));
    await waitFor(() => expect(release).toHaveBeenCalled());
    expect(screen.queryByTestId("gps-keep-open")).toBeNull();
  });
});

describe("4.1 / 4.3 map buttons", () => {
  it("the live map has zoom in/out and 'show everything'; 'follow' appears only for your own vehicle", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("/api/locations/map")) return json(200, { vehicles: [], pickups: [], routes: [], vehiclesWithoutLocation: 0 });
      return json(401, {});
    });
    const { unmount } = render(wrap(<LiveMap />));
    for (const name of ["Zoom in", "Zoom out", "Show everything"]) expect(await screen.findByRole("button", { name })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Follow my bus" })).toBeNull();
    unmount();
    render(wrap(<LiveMap followVehicle={{ type: "Bus", id: 3 }} followLabel="map.followMyBus" />));
    const follow = await screen.findByRole("button", { name: "Follow my bus" });
    expect(follow).toBeDisabled(); // the bus is not sharing GPS yet
    await act(async () => undefined);
  });
});

describe("4.8 index.html", () => {
  it("has no Lovable tags or TODO, and uses our own OG image", () => {
    const root = resolve(__dirname, "../..");
    const html = readFileSync(resolve(root, "index.html"), "utf8");
    expect(html).not.toMatch(/lovable|TODO/i);
    expect(html).toContain('content="/og-image.png"');
    expect(existsSync(resolve(root, "public/og-image.png"))).toBe(true);
    const pkg = readFileSync(resolve(root, "package.json"), "utf8");
    expect(pkg).not.toContain("lovable-tagger");
  });
});
