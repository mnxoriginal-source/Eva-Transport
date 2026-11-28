import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/contexts/AuthProvider";
import { LanguageProvider } from "@/contexts/LanguageProvider";
import { ThemeProvider } from "@/contexts/ThemeProvider";
import Index from "@/pages/Index";
import RoleIntroduction from "@/pages/RoleIntroduction";
import FeaturePage from "@/pages/FeaturePage";
import { LANDING_FEATURES, PUBLIC_ROLES, ROLE_FEATURES, featuresOf } from "@/features/registry";
import { featureTranslations } from "@/i18n/features";

vi.mock("@/lib/realtime", () => ({
  startRealtime: vi.fn(), stopRealtime: vi.fn(), onRealtime: () => () => undefined, onRealtimeStatus: () => () => undefined, hubSendMessage: vi.fn(),
}));

beforeAll(() => {
  // framer-motion's in-view animations need IntersectionObserver, which jsdom lacks.
  class IO { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
  vi.stubGlobal("IntersectionObserver", IO);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});
beforeEach(() => vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 401 }))));
afterEach(() => { cleanup(); localStorage.clear(); });

let currentPath = "";
const PathSpy = () => { currentPath = useLocation().pathname; return null; };

const renderAt = (path: string) => render(
  <QueryClientProvider client={new QueryClient()}>
    <ThemeProvider><LanguageProvider><AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <PathSpy />
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/intro" element={<Navigate to="/" replace />} />
          <Route path="/intro/:role" element={<RoleIntroduction />} />
          <Route path="/feature/:id" element={<FeaturePage />} />
          <Route path="/feature/:role/:featureId" element={<FeaturePage />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider></LanguageProvider></ThemeProvider>
  </QueryClientProvider>,
);

const card = (slug: string) => document.querySelector(`[data-feature="${slug}"]`) as HTMLElement;

describe("feature registry", () => {
  it("has 6 features for each of the 3 public roles and 4 landing features, with unique slugs and translated bullets", () => {
    expect(PUBLIC_ROLES).toEqual(["worker", "bus-driver", "truck-driver"]);
    for (const r of PUBLIC_ROLES) expect(featuresOf(r)).toHaveLength(6);
    expect(ROLE_FEATURES).toHaveLength(18);
    expect(LANDING_FEATURES.map((f) => f.slug)).toEqual(["tracking", "routing", "analytics", "alerts"]);
    for (const r of PUBLIC_ROLES) expect(new Set(featuresOf(r).map((f) => f.slug)).size).toBe(6);
    const keys = featureTranslations as Record<string, { en: string; ar: string }>;
    for (const f of [...ROLE_FEATURES, ...LANDING_FEATURES]) {
      expect(f.bullets).toHaveLength(3);
      for (const b of f.bullets) { expect(keys[b]?.en).toBeTruthy(); expect(keys[b]?.ar).toBeTruthy(); }
    }
  });
});

describe("feature cards open their own page", () => {
  it.each(ROLE_FEATURES.map((f) => [`${f.role}/${f.slug}`, f] as const))("%s: card → page whose <h1> is the card's title", (_name, f) => {
    renderAt(`/intro/${f.role}`);
    const c = card(f.slug);
    expect(c).toBeTruthy();
    expect(c.tagName).toBe("BUTTON"); // clickable and keyboard-accessible (Enter / Space)
    const title = c.querySelector("h3")!.textContent!;
    fireEvent.click(c);
    expect(currentPath).toBe(`/feature/${f.role}/${f.slug}`);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
    expect(screen.getByTestId("feature-demo").getAttribute("data-demo")).toBe(f.demo);
  });

  it.each(LANDING_FEATURES.map((f) => [f.slug, f] as const))("landing %s: card → page whose <h1> is the card's title", (_name, f) => {
    renderAt("/");
    const c = card(f.slug);
    expect(c.tagName).toBe("BUTTON");
    const title = c.querySelector("h3")!.textContent!;
    fireEvent.click(c);
    expect(currentPath).toBe(`/feature/${f.slug}`);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
    expect(screen.getByTestId("feature-demo").getAttribute("data-demo")).toBe(f.demo);
  });
});

describe("intro and feature routes", () => {
  it("/intro/:role survives a reload (the role comes from the URL)", () => {
    renderAt("/intro/truck-driver");
    expect(currentPath).toBe("/intro/truck-driver");
    expect(card("cargo")).toBeTruthy();
    expect(card("worker-locations")).toBeNull();
  });

  it.each(["/intro", "/intro/admin", "/intro/supervisor"])("%s goes to the landing page", (path) => {
    renderAt(path);
    expect(currentPath).toBe("/");
  });

  it.each(["/feature/admin/team", "/feature/admin/tracking", "/feature/worker/cargo", "/feature/nope", "/feature/live-tracking"])("%s shows a translated 'Feature not found'", (path) => {
    renderAt(path);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Feature not found");
  });

  it("'Feature not found' is in Arabic when Arabic is chosen", () => {
    localStorage.setItem("eva-lang", "ar");
    renderAt("/feature/admin/team");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("الميزة غير موجودة");
  });

  it("Back on a page opened directly goes to that role's intro, not out of the app", () => {
    renderAt("/feature/bus-driver/worker-locations");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(currentPath).toBe("/intro/bus-driver");
  });
});
