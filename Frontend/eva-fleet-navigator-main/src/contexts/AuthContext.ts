import { createContext, useContext } from "react";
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

export const toUser = (me: MeDto): User => ({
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

export interface AuthContextType {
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

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
