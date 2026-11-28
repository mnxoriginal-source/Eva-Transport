import {
  Bus, Truck, User, Shield, MapPin, MessageSquare, Bell, BarChart3, Settings, Home, AlertTriangle,
  Navigation, Package, Users, FileText, Clock, Building2, Wrench, Route, IdCard,
} from "lucide-react";
import type { AppRole } from "@/contexts/AuthContext";
import type { TranslationKey } from "@/contexts/LanguageContext";

export type NavItem = { labelKey: TranslationKey; icon: React.ElementType; id: string };

// Navigation is a UI convenience only – every action is authorised again by the API.
export const roleConfig: Record<AppRole, { labelKey: TranslationKey; icon: React.ElementType; nav: NavItem[] }> = {
  worker: {
    labelKey: "role.worker",
    icon: User,
    nav: [
      { labelKey: "nav.dashboard", icon: Home, id: "dashboard" },
      { labelKey: "nav.map", icon: MapPin, id: "map" },
      { labelKey: "nav.messages", icon: MessageSquare, id: "messages" },
      { labelKey: "nav.notifications", icon: Bell, id: "notifications" },
      { labelKey: "nav.report", icon: AlertTriangle, id: "report" },
    ],
  },
  "bus-driver": {
    labelKey: "role.bus",
    icon: Bus,
    nav: [
      { labelKey: "nav.dashboard", icon: Home, id: "dashboard" },
      { labelKey: "nav.routemap", icon: Navigation, id: "map" },
      { labelKey: "nav.workers", icon: Users, id: "workers" },
      { labelKey: "nav.status", icon: Clock, id: "status" },
      { labelKey: "nav.reports", icon: FileText, id: "reports" },
      { labelKey: "nav.messages", icon: MessageSquare, id: "messages" },
    ],
  },
  "truck-driver": {
    labelKey: "role.truck",
    icon: Truck,
    nav: [
      { labelKey: "nav.dashboard", icon: Home, id: "dashboard" },
      { labelKey: "nav.deliveries", icon: Package, id: "deliveries" },
      { labelKey: "nav.routemap", icon: Navigation, id: "map" },
      { labelKey: "nav.reports", icon: FileText, id: "reports" },
      { labelKey: "nav.messages", icon: MessageSquare, id: "messages" },
    ],
  },
  admin: {
    labelKey: "role.administrator",
    icon: Shield,
    nav: [
      { labelKey: "nav.dashboard", icon: Home, id: "dashboard" },
      { labelKey: "nav.tracking", icon: MapPin, id: "map" },
      { labelKey: "nav.users", icon: Users, id: "users" },
      { labelKey: "nav.companies", icon: Building2, id: "companies" },
      { labelKey: "nav.employees", icon: IdCard, id: "employees" },
      { labelKey: "nav.fleet", icon: Bus, id: "fleet" },
      { labelKey: "nav.drivers", icon: User, id: "drivers" },
      { labelKey: "nav.trips", icon: Route, id: "trips" },
      { labelKey: "nav.reports", icon: FileText, id: "reports" },
      { labelKey: "nav.maintenance", icon: Wrench, id: "maintenance" },
      { labelKey: "nav.analytics", icon: BarChart3, id: "analytics" },
      { labelKey: "nav.messages", icon: MessageSquare, id: "messages" },
      { labelKey: "nav.notifications", icon: Bell, id: "notifications" },
      { labelKey: "nav.settings", icon: Settings, id: "settings" },
    ],
  },
};
