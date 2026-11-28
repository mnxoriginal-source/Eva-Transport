import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/contexts/AuthProvider";
import { LanguageProvider } from "@/contexts/LanguageProvider";
import { ThemeProvider } from "@/contexts/ThemeProvider";
import DashboardLayout from "@/components/DashboardLayout";
import { session } from "@/lib/api";

vi.mock("@/lib/realtime", () => ({
  startRealtime: vi.fn(), stopRealtime: vi.fn(), onRealtime: () => () => undefined, onRealtimeStatus: () => () => undefined, hubSendMessage: vi.fn(),
}));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const user = { id: "u1", fullName: "Omar", email: "o@eva.test", role: "Employee", isActive: true, companyId: 1, companyName: "Co", employeeId: 1, busDriverId: null, truckDriverId: null, phoneNumber: null, createdAt: "", lastLoginAt: null, mustChangePassword: false };

describe("sign out from the sidebar", () => {
  const fetchMock = vi.fn();
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); session.set(null); });
  afterEach(() => vi.unstubAllGlobals());

  it("asks first: Cancel keeps the session, Sign out ends it", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith("/api/auth/refresh")) return json(200, { accessToken: "t", expiresAt: new Date(Date.now() + 600_000).toISOString(), user });
      if (url.endsWith("/api/auth/logout")) return new Response(null, { status: 204 });
      return json(200, { items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0, count: 0 });
    });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ThemeProvider><LanguageProvider><AuthProvider>
          <MemoryRouter initialEntries={["/worker"]}>
            <Routes>
              <Route path="/worker" element={<DashboardLayout>{() => <p>worker page</p>}</DashboardLayout>} />
              <Route path="/" element={<p>landing</p>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider></LanguageProvider></ThemeProvider>
      </QueryClientProvider>,
    );
    const logoutCalls = () => fetchMock.mock.calls.filter(([u]) => String(u).endsWith("/api/auth/logout")).length;

    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByText("Are you sure you want to sign out?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByText("Are you sure you want to sign out?")).not.toBeInTheDocument());
    expect(logoutCalls()).toBe(0);
    expect(screen.getByText("worker page")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(dialog.querySelector("button.bg-destructive")!);
    await waitFor(() => expect(logoutCalls()).toBe(1));
    expect(await screen.findByText("landing")).toBeInTheDocument();
  });
});
