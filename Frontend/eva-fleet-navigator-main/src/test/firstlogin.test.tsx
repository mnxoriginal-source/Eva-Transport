import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/contexts/AuthProvider";
import { LanguageProvider } from "@/contexts/LanguageProvider";
import { ThemeProvider } from "@/contexts/ThemeProvider";
import { ProtectedRoute } from "@/App";
import LoginPage from "@/pages/LoginPage";
import ChangePasswordPage from "@/pages/ChangePasswordPage";
import ProfilePage from "@/pages/ProfilePage";
import { session } from "@/lib/api";
import { startRealtime } from "@/lib/realtime";

vi.mock("@/lib/realtime", () => ({
  startRealtime: vi.fn(), stopRealtime: vi.fn(), onRealtime: () => () => undefined, onRealtimeStatus: () => () => undefined, hubSendMessage: vi.fn(),
}));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const me = (role: string, mustChangePassword: boolean, extra: Record<string, unknown> = {}) => ({
  id: "u1", fullName: "Omar Driver", email: "omar@eva.test", role, isActive: true, companyId: 1, companyName: "Eva Co",
  employeeId: null, busDriverId: null, truckDriverId: null, phoneNumber: "0100", createdAt: "", lastLoginAt: null, mustChangePassword, ...extra,
});
const auth = (user: unknown) => ({ accessToken: "t", expiresAt: new Date(Date.now() + 600_000).toISOString(), user });

const wrap = (ui: React.ReactNode, path: string) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ThemeProvider><LanguageProvider><AuthProvider><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></AuthProvider></LanguageProvider></ThemeProvider>
  </QueryClientProvider>
);
const routes = (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/change-password" element={<ChangePasswordPage />} />
    <Route path="/bus-driver" element={<ProtectedRoute allowedRoles={["bus-driver"]}><p>driver home</p></ProtectedRoute>} />
    <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
  </Routes>
);

describe("first sign-in and read-only profile", () => {
  const fetchMock = vi.fn();
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); session.set(null); vi.mocked(startRealtime).mockClear(); });
  afterEach(() => vi.unstubAllGlobals());

  it("login page offers no self-service reset, only 'ask your administrator'", async () => {
    fetchMock.mockResolvedValue(json(401, {}));
    render(wrap(routes, "/login"));
    expect(await screen.findByTestId("ask-admin")).toHaveTextContent(/ask your administrator/i);
    expect(screen.queryByText(/forgot password\?$/i)).not.toBeInTheDocument();
  });

  it("a user who must change the password is sent to /change-password, then to their dashboard", async () => {
    let changed = false;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/auth/refresh")) return json(401, {});
      if (url.endsWith("/api/setup/status")) return json(200, { requiresSetup: false, setupEnabled: false });
      if (url.endsWith("/api/auth/login")) return json(200, auth(me("BusDriver", true)));
      if (url.endsWith("/api/auth/change-password")) {
        expect(JSON.parse(String(init?.body))).toEqual({ currentPassword: "Temp#Pass123", newPassword: "Mine#Pass456" });
        changed = true;
        return json(200, auth(me("BusDriver", false)));
      }
      return json(200, {});
    });
    render(wrap(routes, "/login"));
    fireEvent.change(await screen.findByLabelText(/email/i), { target: { value: "omar@eva.test" } });
    fireEvent.change(document.getElementById("login-password")!, { target: { value: "Temp#Pass123" } });
    fireEvent.submit(document.getElementById("login-password")!.closest("form")!);

    expect(await screen.findByText(/choose your own password/i, {}, { timeout: 3000 })).toBeInTheDocument();
    expect(startRealtime).not.toHaveBeenCalled(); // nothing else is used until the password is changed

    fireEvent.change(document.getElementById("cp-current")!, { target: { value: "Temp#Pass123" } });
    // Re-using the administrator's password is refused in the UI.
    fireEvent.change(document.getElementById("cp-new")!, { target: { value: "Temp#Pass123" } });
    fireEvent.change(document.getElementById("cp-new-confirm")!, { target: { value: "Temp#Pass123" } });
    fireEvent.click(screen.getByRole("button", { name: /save and continue/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/different/i);

    fireEvent.change(document.getElementById("cp-new")!, { target: { value: "Mine#Pass456" } });
    fireEvent.change(document.getElementById("cp-new-confirm")!, { target: { value: "Mine#Pass456" } });
    fireEvent.click(screen.getByRole("button", { name: /save and continue/i }));
    expect(await screen.findByText("driver home")).toBeInTheDocument();
    expect(changed).toBe(true);
    await waitFor(() => expect(startRealtime).toHaveBeenCalled());
  });

  it("protected pages redirect to /change-password while the change is pending", async () => {
    fetchMock.mockResolvedValue(json(200, auth(me("BusDriver", true))));
    render(wrap(routes, "/bus-driver"));
    expect(await screen.findByText(/choose your own password/i)).toBeInTheDocument();
    expect(screen.queryByText("driver home")).not.toBeInTheDocument();
  });

  it("non-admin profile is read-only text with the administrator note", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith("/api/auth/refresh")) return json(200, auth(me("BusDriver", false, { busDriverId: 4 })));
      if (url.endsWith("/api/auth/me")) return json(200, me("BusDriver", false, { busDriverId: 4 }));
      if (url.endsWith("/api/bus-drivers/4")) return json(200, { id: 4, name: "Omar Driver", type: "D", licenseNumber: "BL-77", phone: "0100", email: "omar@eva.test", isActive: true, companyId: 1, companyName: "Eva Co", vehicles: [{ id: 3, plateNumber: "BUS-1" }], hasAccount: true, userId: "u1" });
      return json(200, {});
    });
    render(wrap(routes, "/profile"));
    const view = await screen.findByTestId("profile-readonly");
    expect(view).toHaveTextContent("Only the administrator can change these details.");
    await waitFor(() => expect(view).toHaveTextContent("BUS-1"));
    expect(view).toHaveTextContent("BL-77 · D");
    expect(document.querySelectorAll("input")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /change password/i })).not.toBeInTheDocument();
  });

  it("the administrator keeps the editable profile and password change", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith("/api/auth/refresh")) return json(200, auth(me("Admin", false, { companyId: null, companyName: null })));
      if (url.endsWith("/api/auth/me")) return json(200, me("Admin", false, { companyId: null, companyName: null }));
      return json(200, {});
    });
    render(wrap(routes, "/profile"));
    expect(await screen.findByRole("button", { name: /change password/i })).toBeInTheDocument();
    expect(screen.queryByTestId("profile-readonly")).not.toBeInTheDocument();
    expect(await screen.findByDisplayValue("Omar Driver")).toBeInTheDocument();
  });
});
