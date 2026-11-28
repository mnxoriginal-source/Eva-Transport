import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/contexts/AuthProvider";
import { LanguageProvider } from "@/contexts/LanguageProvider";
import { ThemeProvider } from "@/contexts/ThemeProvider";
import { FleetPanel, TripsPanel } from "@/components/admin/ManagementPanels";
import DevDatabaseBadge from "@/components/DevDatabaseBadge";
import { session } from "@/lib/api";

vi.mock("@/lib/realtime", () => ({
  startRealtime: vi.fn(), stopRealtime: vi.fn(), onRealtime: () => () => undefined, onRealtimeStatus: () => () => undefined, hubSendMessage: vi.fn(),
}));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const page = <T,>(items: T[]) => ({ items, page: 1, pageSize: 10, totalCount: items.length, totalPages: 1 });
const admin = { id: "a1", fullName: "Admin", email: "admin@eva.test", role: "Admin", isActive: true, companyId: null, companyName: null, employeeId: null, busDriverId: null, truckDriverId: null, phoneNumber: null, createdAt: "", lastLoginAt: null, mustChangePassword: false };
const company = { id: 7, name: "Eva Co", address: "Cairo", phone: "1", email: null, isActive: true, createdAt: "", employeeCount: 0, busCount: 1, truckCount: 1 };
const vehicle = (id: number, plate: string, drivers: { id: number; name: string }[]) => ({
  id, vehicleType: "Bus", plateNumber: plate, capacity: 30, isActive: true, model: null, companyId: 7, companyName: "Eva Co", drivers: drivers.map((d) => ({ ...d, phone: "1" })),
  lastLatitude: null, lastLongitude: null, lastSpeedKmh: null, lastHeading: null, lastLocationAt: null, currentTripStatus: null, currentTripId: null,
});
const driver = (id: number, name: string) => ({ id, name, type: "D", licenseNumber: "L" + id, phone: "1", isActive: true, companyId: 7, companyName: "Eva Co", vehicles: [], hasAccount: true, userId: "u" + id, email: null });

type Handler = (url: string, init?: RequestInit) => Response | undefined;
const fetchMock = vi.fn();
const setup = (handler: Handler) =>
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/api/auth/refresh")) return json(200, { accessToken: "t", expiresAt: new Date(Date.now() + 600_000).toISOString(), user: admin });
    if (url.includes("/api/companies")) return json(200, page([company]));
    return handler(url, init) ?? json(200, page([]));
  });
const wrap = (ui: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ThemeProvider><LanguageProvider><AuthProvider><MemoryRouter>{ui}</MemoryRouter></AuthProvider></LanguageProvider></ThemeProvider>
  </QueryClientProvider>
);
const el = (id: string) => document.getElementById(id) as HTMLSelectElement;
const pickCompany = async () => {
  await waitFor(() => expect(within(el("f-companyId") as unknown as HTMLElement).getByText("Eva Co")).toBeInTheDocument());
  fireEvent.change(el("f-companyId"), { target: { value: "7" } });
};

beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); session.set(null); });
afterEach(() => vi.unstubAllGlobals());

describe("review fixes", () => {
  it("1+2: Add bus shows Driver at once ('Choose the company first'), then load errors offer Retry and an empty list says so", async () => {
    let driversCalls = 0;
    setup((url) => {
      if (url.includes("/api/bus-drivers")) {
        driversCalls++;
        return driversCalls <= 2 ? json(500, { title: "Server error" }) : json(200, page([]));
      }
      return undefined;
    });
    render(wrap(<FleetPanel />));
    fireEvent.click(await screen.findByRole("button", { name: "Add" }));

    // Visible straight away, but disabled until a company is chosen.
    const sel = el("f-driverId");
    expect(sel).toBeTruthy();
    expect(sel.disabled).toBe(true);
    expect(screen.getByTestId("f-driverId-blocked")).toHaveTextContent("Choose the company first");
    expect(driversCalls).toBe(0);

    await pickCompany();
    // The request fails (it is retried once) → "Couldn't load – Retry", not a silent "—".
    const alert = await screen.findByRole("alert", {}, { timeout: 4000 });
    expect(alert).toHaveTextContent("Couldn't load");
    expect(el("f-driverId").options[0].text).toBe("Couldn't load");
    fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
    // Retry works; the company has no drivers → it says so.
    expect(await screen.findByText("No drivers in this company yet", { selector: "p" })).toBeInTheDocument();
    expect(el("f-driverId").options[0].text).toBe("No drivers in this company yet");
    expect(el("f-driverId").disabled).toBe(false);
  });

  it("3: picking a bus or truck in a trip fills in its assigned driver", async () => {
    setup((url) => {
      if (url.includes("/api/buses")) return json(200, page([vehicle(3, "BUS-1", [{ id: 9, name: "Hassan" }]), vehicle(4, "BUS-2", [])]));
      if (url.includes("/api/bus-drivers")) return json(200, page([driver(9, "Hassan"), driver(10, "Omar")]));
      if (url.includes("/api/trucks")) return json(200, page([vehicle(5, "TRK-1", [{ id: 21, name: "Karim" }])]));
      if (url.includes("/api/truck-drivers")) return json(200, page([driver(21, "Karim")]));
      return undefined;
    });
    render(wrap(<TripsPanel />));
    fireEvent.click(await screen.findByRole("button", { name: "Add" }));
    expect(screen.getByTestId("f-busId-blocked")).toHaveTextContent("Choose the company first");
    await pickCompany();

    await waitFor(() => expect(within(el("f-busId") as unknown as HTMLElement).getByText("BUS-1 (30) · Hassan")).toBeInTheDocument());
    await waitFor(() => expect(within(el("f-busDriverId") as unknown as HTMLElement).getByText("Omar")).toBeInTheDocument());
    fireEvent.change(el("f-busId"), { target: { value: "3" } });
    expect(el("f-busDriverId").value).toBe("9");
    // A bus without an assigned driver clears the driver.
    expect(within(el("f-busId") as unknown as HTMLElement).getByText("BUS-2 (30) · no driver")).toBeInTheDocument();
    fireEvent.change(el("f-busId"), { target: { value: "4" } });
    expect(el("f-busDriverId").value).toBe("");
  });

  it("3: the truck trip form fills in the truck's driver too", async () => {
    setup((url) => {
      if (url.includes("/api/trucks")) return json(200, page([vehicle(5, "TRK-1", [{ id: 21, name: "Karim" }])]));
      if (url.includes("/api/truck-drivers")) return json(200, page([driver(21, "Karim")]));
      return undefined;
    });
    render(wrap(<TripsPanel />));
    fireEvent.click(await screen.findByRole("button", { name: "Truck trips / deliveries" }));
    fireEvent.click(await screen.findByRole("button", { name: "Add" }));
    await pickCompany();
    await waitFor(() => expect(within(el("f-truckId") as unknown as HTMLElement).getByText("TRK-1 · Karim")).toBeInTheDocument());
    await waitFor(() => expect(within(el("f-truckDriverId") as unknown as HTMLElement).getByText("Karim")).toBeInTheDocument());
    fireEvent.change(el("f-truckId"), { target: { value: "5" } });
    expect(el("f-truckDriverId").value).toBe("21");
  });

  it("4: the DEV DATABASE badge appears only on the dev database", async () => {
    setup((url) => (url.endsWith("/api/dashboard/database") ? json(200, { isDevDatabase: true }) : undefined));
    const { unmount } = render(wrap(<DevDatabaseBadge />));
    expect(await screen.findByTestId("dev-db-badge")).toHaveTextContent("DEV DATABASE");
    unmount();

    fetchMock.mockReset();
    setup((url) => (url.endsWith("/api/dashboard/database") ? json(200, { isDevDatabase: false }) : undefined));
    render(wrap(<DevDatabaseBadge />));
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/api/dashboard/database"))).toBe(true));
    expect(screen.queryByTestId("dev-db-badge")).toBeNull();
  });
});
