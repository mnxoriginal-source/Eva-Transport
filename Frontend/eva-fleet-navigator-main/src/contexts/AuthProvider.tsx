import { useState, useEffect, useCallback, ReactNode } from "react";
import { api, refreshSession, session } from "@/lib/api";
import { startRealtime, stopRealtime } from "@/lib/realtime";
import type { AuthResponse, MeDto } from "@/lib/types";
import { AuthContext, toUser, type User, type UserRole } from "./AuthContext";

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingRole, setPendingRole] = useState<UserRole | null>(null);

  // The old simulated session (random UUID in localStorage) is no longer used.
  useEffect(() => {
    localStorage.removeItem("eva-user");
  }, []);

  // Keep React state in sync with token refreshes / session loss.
  useEffect(() => session.subscribe((me) => setUser(me ? toUser(me) : null)), []);

  // Restore the session from the httpOnly refresh cookie on first load.
  useEffect(() => {
    let cancelled = false;
    refreshSession().finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  // One real-time connection while signed in.
  // Not while the first-login password change is pending: the server refuses everything else until then.
  const userId = user && !user.mustChangePassword ? user.id : undefined;
  useEffect(() => {
    if (!userId) return;
    startRealtime();
    return () => {
      stopRealtime();
    };
  }, [userId]);

  const applyAuth = useCallback((auth: AuthResponse) => session.set(auth), []);

  const login = useCallback(async (email: string, password: string) => {
    const auth = await api.post<AuthResponse>("/api/auth/login", { email, password }, { skipAuthRefresh: true });
    session.set(auth);
    setPendingRole(null);
    return toUser(auth.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/api/auth/logout", undefined, { skipAuthRefresh: true });
    } finally {
      session.set(null);
      setPendingRole(null);
      await stopRealtime();
    }
  }, []);

  const setMe = useCallback((me: MeDto) => setUser(toUser(me)), []);

  return (
    <AuthContext.Provider value={{ user, loading, pendingRole, setPendingRole, login, logout, applyAuth, setMe }}>
      {children}
    </AuthContext.Provider>
  );
};
