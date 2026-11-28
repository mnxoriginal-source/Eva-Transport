import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/contexts/AuthProvider";
import { LanguageProvider } from "@/contexts/LanguageProvider";
import { ThemeProvider } from "@/contexts/ThemeProvider";
import { DriversPanel, EmployeesPanel, UsersPanel } from "@/components/admin/ManagementPanels";
import { ApiError, api, session } from "@/lib/api";
import { generatePassword, passwordOk } from "@/lib/password";

vi.mock("@/lib/realtime", () => ({
  startRealtime: vi.fn(), stopRealtime: vi.fn(), onRealtime: () => () => undefined, onRealtimeStatus: () => () => undefined, hubSendMessage: vi.fn(),
}));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const page = <T,>(items: T[]) => ({ items, page: 1, pageSize: 10, totalCount: items.length, totalPages: 1 });
const admin = { id: "a1", fullName: "Admin", email: "admin@eva.test", role: "Admin", isActive: true, companyId: null, companyName: null, employeeId: null, busDriverId: null, truckDriverId: null, phoneNumber: null, createdAt: "", lastLoginAt: null, mustChangePassword: false };
const company = { id: 7, name: "Eva Co", address: "Cairo", phone: "1", email: null, isActive: true, createdAt: "", employeeCount: 0, busCount: 1, truckCount: 0 };
const bus = { id: 3, vehicleType: "Bus", plateNumber: "BUS-1", capacity: 30, isActive: true, model: null, companyId: 7, companyName: "Eva Co", drivers: [{ id: 9, name: "Hassan", phone: "1" }], lastLatitude: null, lastLongitude: null, lastSpeedKmh: null, lastHeading: null, lastLocationAt: null, currentTripStatus: null, currentTripId: null };

type Handler = (url: string, init?: RequestInit) => Response | undefined;
const setup = (fetchMock: ReturnType<typeof vi.fn>, handler: Handler) => {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/api/auth/refresh")) return json(200, { accessToken: "t", expiresAt: new Date(Date.now() + 600_000).toISOString(), user: admin });
    if (url.includes("/api/companies")) return json(200, page([company]));
    return handler(url, init) ?? json(200, page([]));
  });
};

const wrap = (ui: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ThemeProvider><LanguageProvider><AuthProvider><MemoryRouter>{ui}</MemoryRouter></AuthProvider></LanguageProvider></ThemeProvider>
  </QueryClientProvider>
);
const bodyOf = (fetchMock: ReturnType<typeof vi.fn>, method: string, path: string) =>
  fetchMock.mock.calls.filter(([u, i]) => String(u).endsWith(path) && i?.method === method).map(([, i]) => JSON.parse(String(i.body)));
const field = (id: string) => document.getElementById(id) as HTMLInputElement;

describe("passwords", () => {
  it("generated passwords always satisfy the server policy; weak ones are rejected", () => {
    for (let i = 0; i < 200; i++) expect(passwordOk(generatePassword())).toBe(true);
    expect(passwordOk("short1A")).toBe(false);
    expect(passwordOk("alllowercase1")).toBe(false);
    expect(passwordOk("NoDigitsHere")).toBe(false);
  });
});

describe("admin account management", () => {
  const fetchMock = vi.fn();
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); session.set(null); });
  afterEach(() => vi.unstubAllGlobals());

  it("ApiError keeps the ProblemDetails code and extras", async () => {
    fetchMock.mockResolvedValue(json(409, { title: "Conflict", detail: "This vehicle is assigned to Hassan. Move it to this driver?", code: "vehicle_assigned", assignedTo: "Hassan" }));
    const err = (await api.post("/api/bus-drivers", {}).catch((e) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("vehicle_assigned");
    expect(err.extra.assignedTo).toBe("Hassan");
  });

  it("Users → Create account: role first, role fields appear, password is sent once and shown in the success dialog", async () => {
    setup(fetchMock, (url, init) => {
      if (url.includes("/api/buses")) return json(200, page([bus]));
      if (url.endsWith("/api/users") && init?.method === "POST")
        return json(201, { ...admin, id: "n1", fullName: "Sara Driver", email: "sara@eva.test", role: "BusDriver", companyId: 7, mustChangePassword: true });
      return undefined;
    });
    render(wrap(<UsersPanel />));
    fireEvent.click(await screen.findByRole("button", { name: /create account/i }));

    const role = field("f-role");
    expect(role.value).toBe("Employee");
    expect(field("f-pickupLocation")).toBeTruthy();
    expect(field("f-licenseNumber")).toBeNull();
    fireEvent.change(role, { target: { value: "BusDriver" } });
    expect(field("f-pickupLocation")).toBeNull();
    expect(field("f-licenseNumber")).toBeTruthy();

    await waitFor(() => expect(within(field("f-companyId") as unknown as HTMLElement).getByText("Eva Co")).toBeInTheDocument());
    fireEvent.change(field("f-companyId"), { target: { value: "7" } });
    await waitFor(() => expect(within(field("f-vehicleId") as unknown as HTMLElement).getByText(/BUS-1 · assigned to Hassan/)).toBeInTheDocument());
    fireEvent.change(field("f-fullName"), { target: { value: "Sara Driver" } });
    fireEvent.change(field("f-phoneNumber"), { target: { value: "01000000000" } });
    fireEvent.change(field("f-email"), { target: { value: "sara@eva.test" } });
    fireEvent.change(field("f-licenseType"), { target: { value: "D" } });
    fireEvent.change(field("f-licenseNumber"), { target: { value: "L-1" } });

    // Weak / mismatched passwords are refused before anything is sent.
    fireEvent.change(field("f-password"), { target: { value: "weak" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => expect(document.querySelector("p.text-destructive")).toHaveTextContent(/at least 8 characters/i));
    expect(bodyOf(fetchMock, "POST", "/api/users")).toHaveLength(0);

    fireEvent.change(field("f-password"), { target: { value: "Strong#Pass1" } });
    fireEvent.change(field("f-password-confirm"), { target: { value: "Strong#Pass1" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    const dialog = await screen.findByTestId("credentials");
    expect(dialog).toHaveTextContent("sara@eva.test");
    expect(dialog).toHaveTextContent("Strong#Pass1");
    expect(screen.getByText(/choose their own password the first time/i)).toBeInTheDocument();
    const [sent] = bodyOf(fetchMock, "POST", "/api/users");
    expect(sent).toMatchObject({ role: "BusDriver", email: "sara@eva.test", password: "Strong#Pass1", companyId: 7, licenseNumber: "L-1", pickupLocation: null });
    expect(sent).not.toHaveProperty("employeeId");
  });

  it("asks before taking a vehicle another driver has, then resends with reassignVehicle", async () => {
    setup(fetchMock, (url, init) => {
      if (url.includes("/api/buses")) return json(200, page([bus]));
      if (url.endsWith("/api/bus-drivers") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        return body.reassignVehicle
          ? json(201, { id: 10, name: "New", type: "D", licenseNumber: "L-2", phone: "1", email: "new@eva.test", isActive: true, companyId: 7, companyName: "Eva Co", vehicles: [{ id: 3, plateNumber: "BUS-1" }], hasAccount: true, userId: "u10" })
          : json(409, { title: "Conflict", detail: "This vehicle is assigned to Hassan. Move it to this driver?", code: "vehicle_assigned", assignedTo: "Hassan" });
      }
      return undefined;
    });
    render(wrap(<DriversPanel />));
    fireEvent.click(await screen.findByRole("button", { name: /add driver/i }));
    await waitFor(() => expect(within(field("f-companyId") as unknown as HTMLElement).getByText("Eva Co")).toBeInTheDocument());
    fireEvent.change(field("f-companyId"), { target: { value: "7" } });
    await waitFor(() => expect(within(field("f-vehicleId") as unknown as HTMLElement).getByText(/BUS-1/)).toBeInTheDocument());
    fireEvent.change(field("f-name"), { target: { value: "New" } });
    fireEvent.change(field("f-type"), { target: { value: "D" } });
    fireEvent.change(field("f-licenseNumber"), { target: { value: "L-2" } });
    fireEvent.change(field("f-phone"), { target: { value: "0100" } });
    fireEvent.change(field("f-email"), { target: { value: "new@eva.test" } });
    fireEvent.change(field("f-password"), { target: { value: "Strong#Pass1" } });
    fireEvent.change(field("f-password-confirm"), { target: { value: "Strong#Pass1" } });
    fireEvent.change(field("f-vehicleId"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(await screen.findByText("This vehicle is assigned to Hassan. Move it to this driver?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /move it to this driver/i }));
    expect(await screen.findByTestId("credentials")).toHaveTextContent("new@eva.test");
    const sent = bodyOf(fetchMock, "POST", "/api/bus-drivers");
    expect(sent.map((b) => b.reassignVehicle)).toEqual([false, true]);
    expect(sent[1]).toMatchObject({ vehicleId: 3, email: "new@eva.test", password: "Strong#Pass1" });
  });

  it("an older employee without a login gets a 'Create login' button that posts to /login", async () => {
    const mina = { id: 5, name: "Mina Salib", phone: "1", email: null, department: null, isActive: true, pickupLocation: "Giza", pickupLatitude: 30, pickupLongitude: 31, companyId: 7, companyName: "Eva Co", hasAccount: false, userId: null };
    setup(fetchMock, (url, init) => {
      if (url.endsWith("/api/employees/5/login") && init?.method === "POST")
        return json(200, { ...admin, id: "m1", fullName: "Mina Salib", email: "mina@eva.test", role: "Employee", employeeId: 5, mustChangePassword: true });
      if (url.includes("/api/employees")) return json(200, page([mina]));
      return undefined;
    });
    render(wrap(<EmployeesPanel />));
    expect(await screen.findByText("No login")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /create login/i }));
    fireEvent.change(field("cl-email"), { target: { value: "mina@eva.test" } });
    fireEvent.change(field("cl-password"), { target: { value: "Strong#Pass1" } });
    fireEvent.change(field("cl-password-confirm"), { target: { value: "Strong#Pass1" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /create login/i }));
    expect(await screen.findByTestId("credentials")).toHaveTextContent("mina@eva.test");
    expect(bodyOf(fetchMock, "POST", "/api/employees/5/login")).toEqual([{ email: "mina@eva.test", password: "Strong#Pass1" }]);
  });
});
