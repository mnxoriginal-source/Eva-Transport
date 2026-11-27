import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { api, ApiError, qs, session } from "@/lib/api";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const me = { id: "u1", fullName: "Test", email: "t@e.st", role: "Admin", isActive: true, companyId: null, companyName: null, employeeId: null, busDriverId: null, truckDriverId: null, phoneNumber: null, createdAt: "", lastLoginAt: null };

describe("api client", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    session.set(null);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends the in-memory bearer token and includes credentials", async () => {
    session.set({ accessToken: "abc", expiresAt: new Date(Date.now() + 600_000).toISOString(), user: me as never });
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await api.get("/api/companies");
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers.Authorization).toBe("Bearer abc");
    expect(init.credentials).toBe("include");
  });

  it("refreshes once on 401 and retries the request with the new token", async () => {
    session.set({ accessToken: "old", expiresAt: new Date().toISOString(), user: me as never });
    fetchMock
      .mockResolvedValueOnce(json(401, { title: "Unauthorized" }))
      .mockResolvedValueOnce(json(200, { accessToken: "new", expiresAt: new Date(Date.now() + 600_000).toISOString(), user: me }))
      .mockResolvedValueOnce(json(200, [1, 2]));
    const result = await api.get<number[]>("/api/companies");
    expect(result).toEqual([1, 2]);
    expect(fetchMock.mock.calls[1][0]).toContain("/api/auth/refresh");
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe("Bearer new");
  });

  it("clears the session when refresh fails", async () => {
    session.set({ accessToken: "old", expiresAt: new Date().toISOString(), user: me as never });
    const listener = vi.fn();
    const off = session.subscribe(listener);
    fetchMock.mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(401, {}));
    await expect(api.get("/api/users")).rejects.toBeInstanceOf(ApiError);
    expect(session.token).toBeNull();
    expect(listener).toHaveBeenLastCalledWith(null);
    off();
  });

  it("maps ProblemDetails and validation errors to ApiError", async () => {
    fetchMock.mockResolvedValueOnce(json(409, { title: "Conflict", detail: "A company with this name already exists." }));
    await expect(api.post("/api/companies", {})).rejects.toMatchObject({ status: 409, message: "A company with this name already exists." });

    fetchMock.mockResolvedValueOnce(json(400, { title: "One or more validation errors occurred.", errors: { Name: ["The Name field is required."] } }));
    const err = (await api.post("/api/companies", {}).catch((e) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toBe("The Name field is required.");
    expect(err.fieldErrors?.Name).toEqual(["The Name field is required."]);
  });

  it("reports network failures clearly", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(api.get("/api/x")).rejects.toMatchObject({ status: 0 });
  });

  it("builds query strings without empty values", () => {
    expect(qs({ page: 1, search: "", companyId: undefined, status: "Open" })).toBe("?page=1&status=Open");
    expect(qs({})).toBe("");
  });
});
