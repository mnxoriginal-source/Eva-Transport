import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RealtimeBridge from "@/components/RealtimeBridge";

const handlers: Record<string, (payload: unknown) => void> = {};
vi.mock("@/lib/realtime", () => ({
  onRealtime: (event: string, h: (p: unknown) => void) => { handlers[event] = h; return () => undefined; },
}));
const toast = vi.fn();
vi.mock("sonner", () => ({ toast: (...args: unknown[]) => toast(...args) }));

describe("realtime notifications", () => {
  it("a new report shows a toast and refreshes the report lists; chat messages do not toast", () => {
    const qc = new QueryClient();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    render(<QueryClientProvider client={qc}><RealtimeBridge /></QueryClientProvider>);

    handlers.notification({ id: 1, type: "Report", title: "New report: Flat tyre", message: "Rear left tyre is flat", isRead: false });
    expect(toast).toHaveBeenCalledWith("New report: Flat tyre", { description: "Rear left tyre is flat" });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["reports"] });

    toast.mockClear();
    handlers.notification({ id: 2, type: "ReportUpdate", title: "Report InProgress: Flat tyre", message: "Status changed", isRead: false });
    expect(toast).toHaveBeenCalledTimes(1);

    toast.mockClear();
    handlers.notification({ id: 3, type: "Message", title: "New message", message: "hi", isRead: false });
    expect(toast).not.toHaveBeenCalled();
  });
});
