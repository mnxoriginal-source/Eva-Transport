import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/contexts/AuthProvider";
import { LanguageProvider } from "@/contexts/LanguageProvider";
import { translations } from "@/i18n/translations";
import { ThemeProvider } from "@/contexts/ThemeProvider";
import Index from "@/pages/Index";

vi.mock("@/lib/realtime", () => ({
  startRealtime: vi.fn(), stopRealtime: vi.fn(), onRealtime: () => () => undefined, onRealtimeStatus: () => () => undefined, hubSendMessage: vi.fn(),
}));

/** Texts shown on the public pages (landing, role intros, feature pages). */
const publicKey = (k: string) => /^(hero|stat|features?|roles?|intro|fb)\./.test(k) && !k.startsWith("role.admin");
const entries = Object.entries(translations as Record<string, { en: string; ar: string }>).filter(([k]) => publicKey(k));

describe("marketing copy is honest (Parts 3 and 4b)", () => {
  it("public texts make no invented claims", () => {
    expect(entries.length).toBeGreaterThan(80);
    const forbidden = [/\bAI\b/, /optimi[sz]ed/i, /every second/i, /exact arrival/i, /\d+\s*%/, /\d+K\+/, /<\s*2s/, /zero missed/i,
      // (ETA and "bus is close" notifications are real since the ETA feature, so they are no longer listed here)
      /live traffic/i, /reroute/i, /truck-specific road restrictions/i, /create (your|an)? ?account/i, /sign up/i, /registration/i];
    // a text may name a missing feature only to say it is not included
    const bad = entries.filter(([, v]) => !/not included/i.test(v.en)).flatMap(([k, v]) => forbidden.filter((re) => re.test(v.en)).map((re) => `${k}: "${v.en}" matches ${re}`));
    expect(bad).toEqual([]);
    // Arabic: no percentages or "AI" claims either
    const badAr = entries.filter(([, v]) => /\d+\s*%|الذكاء الاصطناعي/.test(v.ar)).map(([k]) => k);
    expect(badAr).toEqual([]);
  });

  it("features that do not exist are labelled as such, and the stop request is a quick message", () => {
    const t = translations as Record<string, { en: string }>;
    expect(t["role.bus.f6.desc"].en).toMatch(/Turn-by-turn directions are not included/);
    expect(t["role.truck.f6.desc"].en).toMatch(/Truck-specific routing is not included/);
    expect(t["role.worker.f4"].en).toBe("Ask the Driver to Stop");
    expect(t["role.worker.f4.desc"].en).toMatch(/quick message/);
    expect(t["intro.cta.desc"].en).toBe("Sign in with the account your administrator created for you.");
    expect(t["worker.eta"].en).toBe("Departure");
    expect(t).not.toHaveProperty("intro.notification");
  });

  describe("landing page", () => {
    beforeAll(() => {
      class IO { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
      vi.stubGlobal("IntersectionObserver", IO);
      vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 401 })));
    });
    it("shows product facts instead of invented statistics", () => {
      render(
        <QueryClientProvider client={new QueryClient()}>
          <ThemeProvider><LanguageProvider><AuthProvider><MemoryRouter><Index /></MemoryRouter></AuthProvider></LanguageProvider></ThemeProvider>
        </QueryClientProvider>,
      );
      for (const fake of ["99.9%", "50K+", "<2s", "30%", "Uptime", "Cost Savings"]) expect(screen.queryByText(fake)).toBeNull();
      for (const fact of ["User roles", "EN · AR", "GPS from the driver's phone", "Chat & notifications"]) expect(screen.getByText(fact)).toBeInTheDocument();
      expect(screen.getByText("Already have an account? Go straight to login")).toBeInTheDocument();
    });
  });
});
