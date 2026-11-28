import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ProtectedRoute } from "@/App";
import LoginPage from "@/pages/LoginPage";
import { roleConfig } from "@/components/DashboardLayout";
import { allowedTypes } from "@/components/reports/Reports";
import { session } from "@/lib/api";

vi.mock("@/lib/realtime", () => ({
  startRealtime: vi.fn(),
  stopRealtime: vi.fn(),
  onRealtime: () => () => undefined,
  onRealtimeStatus: () => () => undefined,
  hubSendMessage: vi.fn(),
}));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const me = (role: string) => ({ id: "u1", fullName: "Omar", email: "o@e.st", role, isActive: true, companyId: 1, companyName: "Co", employeeId: null, busDriverId: 1, truckDriverId: null, phoneNumber: null, createdAt: "", lastLoginAt: null });

const wrap = (ui: React.ReactNode, path: string) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

describe("routing and auth", () => {
  const fetchMock = vi.fn();
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); session.set(null); });
  afterEach(() => vi.unstubAllGlobals());

  it("redirects anonymous users from protected routes to /login", async () => {
    fetchMock.mockResolvedValue(json(401, {})); // no refresh cookie
    render(wrap(
      <Routes>
        <Route path="/admin" element={<ProtectedRoute allowedRoles={["admin"]}><p>secret admin</p></ProtectedRoute>} />
        <Route path="/login" element={<p>login screen</p>} />
      </Routes>, "/admin"));
    expect(await screen.findByText("login screen")).toBeInTheDocument();
    expect(screen.queryByText("secret admin")).not.toBeInTheDocument();
  });

  it("sends a signed-in user with the wrong role to their own dashboard", async () => {
    fetchMock.mockResolvedValue(json(200, { accessToken: "t", expiresAt: new Date(Date.now() + 600_000).toISOString(), user: me("BusDriver") }));
    render(wrap(
      <Routes>
        <Route path="/admin" element={<ProtectedRoute allowedRoles={["admin"]}><p>secret admin</p></ProtectedRoute>} />
        <Route path="/bus-driver" element={<p>driver home</p>} />
      </Routes>, "/admin"));
    expect(await screen.findByText("driver home")).toBeInTheDocument();
  });

  it("with an existing admin session, /login shows the form and a signed-in card instead of redirecting", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith("/api/auth/refresh")) return json(200, { accessToken: "t", expiresAt: new Date(Date.now() + 600_000).toISOString(), user: me("Admin") });
      if (url.endsWith("/api/setup/status")) return json(200, { requiresSetup: false, setupEnabled: false });
      return json(404, {});
    });
    render(wrap(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin" element={<p>admin home</p>} />
      </Routes>, "/login"));
    expect(await screen.findByTestId("signed-in-card")).toHaveTextContent(/Omar.*Administrator/);
    expect(screen.getByPlaceholderText("name@company.com")).toBeInTheDocument();
    expect(screen.queryByText("admin home")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /continue to my dashboard/i }));
    expect(await screen.findByText("admin home")).toBeInTheDocument();
  });

  it.each([
    ["Admin", "/admin"],
    ["BusDriver", "/bus-driver"],
    ["TruckDriver", "/truck-driver"],
    ["Employee", "/worker"],
  ])("logging in as %s opens %s even while an admin session exists", async (role, path) => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/auth/refresh")) return json(200, { accessToken: "a", expiresAt: new Date(Date.now() + 600_000).toISOString(), user: me("Admin") });
      if (url.endsWith("/api/setup/status")) return json(200, { requiresSetup: false, setupEnabled: false });
      if (url.endsWith("/api/auth/login")) {
        const body = JSON.parse(String(init?.body));
        if (body.password !== "Right#Pass1") return json(401, { title: "Unauthorized", detail: "Invalid email or password." });
        return json(200, { accessToken: "t", expiresAt: new Date(Date.now() + 600_000).toISOString(), user: me(role) });
      }
      return json(404, {});
    });
    render(wrap(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        {["/admin", "/bus-driver", "/truck-driver", "/worker"].map((p) => <Route key={p} path={p} element={<p>home {p}</p>} />)}
      </Routes>, "/login"));

    await screen.findByTestId("signed-in-card");
    fireEvent.change(screen.getByPlaceholderText("name@company.com"), { target: { value: "o@e.st" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••••"), { target: { value: "Wrong#Pass1" } });
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(await screen.findByText("Invalid email or password.")).toBeInTheDocument();
    expect(screen.queryByText(/^home /)).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("••••••••••"), { target: { value: "Right#Pass1" } });
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(await screen.findByText(`home ${path}`, {}, { timeout: 3000 })).toBeInTheDocument();
    const loginCall = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/api/auth/login"));
    expect(loginCall?.[1]?.credentials).toBe("include");
  });

  it("offers no public sign-up on the login page", async () => {
    fetchMock.mockResolvedValue(json(401, {}));
    render(wrap(<Routes><Route path="/login" element={<LoginPage />} /></Routes>, "/login"));
    await screen.findByPlaceholderText("name@company.com");
    expect(screen.queryByText(/create account/i)).not.toBeInTheDocument();
    expect(screen.getByText(/created by your administrator/i)).toBeInTheDocument();
  });

  it.each([
    ["Admin", "admin home", ["/worker", "/bus-driver", "/truck-driver"]],
    ["BusDriver", "bus home", ["/admin", "/worker", "/truck-driver"]],
    ["TruckDriver", "truck home", ["/admin", "/worker", "/bus-driver"]],
    ["Employee", "worker home", ["/admin", "/bus-driver", "/truck-driver"]],
  ])("a %s typing another role's URL is sent back to their own page", async (role, home, others) => {
    for (const path of others) {
      fetchMock.mockResolvedValue(json(200, { accessToken: "t", expiresAt: new Date(Date.now() + 600_000).toISOString(), user: me(role) }));
      session.set(null);
      const { unmount } = render(wrap(
        <Routes>
          <Route path="/admin" element={<ProtectedRoute allowedRoles={["admin"]}><p>admin home</p></ProtectedRoute>} />
          <Route path="/worker" element={<ProtectedRoute allowedRoles={["worker"]}><p>worker home</p></ProtectedRoute>} />
          <Route path="/bus-driver" element={<ProtectedRoute allowedRoles={["bus-driver"]}><p>bus home</p></ProtectedRoute>} />
          <Route path="/truck-driver" element={<ProtectedRoute allowedRoles={["truck-driver"]}><p>truck home</p></ProtectedRoute>} />
        </Routes>, path));
      expect(await screen.findByText(home)).toBeInTheDocument();
      unmount();
    }
  });

});

describe("role-based UI configuration", () => {
  it("shows management sections only to managers", () => {
    const ids = (r: keyof typeof roleConfig) => roleConfig[r].nav.map((n) => n.id);
    expect(ids("admin")).toEqual(expect.arrayContaining(["users", "companies", "settings", "trips", "reports"]));
    expect(Object.keys(roleConfig).sort()).toEqual(["admin", "bus-driver", "truck-driver", "worker"]); // no supervisor portal
    expect(ids("worker")).not.toContain("users");
    expect(ids("bus-driver")).toEqual(expect.arrayContaining(["workers", "status", "reports", "messages"]));
    expect(ids("truck-driver")).toContain("deliveries");
  });

  it("limits report types per role (mirrors server rules)", () => {
    expect(allowedTypes("worker")).toEqual(["EmployeeRequest", "Incident", "Operational"]);
    expect(allowedTypes("bus-driver")).not.toContain("TruckMaintenance");
    expect(allowedTypes("truck-driver")).not.toContain("BusMaintenance");
    expect(allowedTypes("admin")).toHaveLength(7);
  });
});
