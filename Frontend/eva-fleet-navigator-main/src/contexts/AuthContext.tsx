import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { api, refreshSession, session } from "@/lib/api";
import { startRealtime, stopRealtime } from "@/lib/realtime";
import type { ApiRole, AuthResponse, MeDto } from "@/lib/types";

/** Roles shown on the public landing / introduction pages (the admin signs in from /login only). */
export type UserRole = "worker" | "bus-driver" | "truck-driver";
/** Roles of signed-in users. */
export type AppRole = UserRole | "admin";

const fromApiRole: Record<ApiRole, AppRole> = {
  Admin: "admin",
  Supervisor: "admin", // legacy role (none exist; new ones are refused by the API) – shown as Admin
  BusDriver: "bus-driver",
  TruckDriver: "truck-driver",
  Employee: "worker",
};

export const roleHome: Record<AppRole, string> = {
  worker: "/worker",
  "bus-driver": "/bus-driver",
  "truck-driver": "/truck-driver",
  admin: "/admin",
};

export interface User {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  apiRole: ApiRole;
  companyId: number | null;
  companyName: string | null;
  employeeId: number | null;
  busDriverId: number | null;
  truckDriverId: number | null;
  phoneNumber: string | null;
  /** Still using the administrator's password: only the change-password screen is available. */
  mustChangePassword: boolean;
}

const toUser = (me: MeDto): User => ({
  id: me.id,
  name: me.fullName,
  email: me.email,
  role: fromApiRole[me.role],
  apiRole: me.role,
  companyId: me.companyId,
  companyName: me.companyName,
  employeeId: me.employeeId,
  busDriverId: me.busDriverId,
  truckDriverId: me.truckDriverId,
  phoneNumber: me.phoneNumber,
  mustChangePassword: !!me.mustChangePassword,
});

interface AuthContextType {
  user: User | null;
  /** True until the initial session restore (refresh cookie) has finished. */
  loading: boolean;
  pendingRole: UserRole | null;
  setPendingRole: (role: UserRole | null) => void;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  applyAuth: (auth: AuthResponse) => void;
  setMe: (me: MeDto) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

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

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
