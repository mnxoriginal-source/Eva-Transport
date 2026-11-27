import { useEffect, useState } from "react";
import { useAuth, AppRole } from "@/contexts/AuthContext";
import { useLanguage, TranslationKey } from "@/contexts/LanguageContext";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Bus, Truck, User, Shield, MapPin, MessageSquare, Bell,
  BarChart3, Settings, LogOut, Menu, X, Home, AlertTriangle,
  Navigation, Package, Users, FileText, Clock, UserCircle, Building2, Wrench, Route, IdCard, Eye,
} from "lucide-react";
import evaLogo from "@/assets/eva-logo.png";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationDropdown from "@/components/NotificationDropdown";
import { onRealtimeStatus, ConnectionStatus } from "@/lib/realtime";

type NavItem = { labelKey: TranslationKey; icon: React.ElementType; id: string };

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
  supervisor: {
    labelKey: "role.supervisor",
    icon: Eye,
    nav: [
      { labelKey: "nav.dashboard", icon: Home, id: "dashboard" },
      { labelKey: "nav.tracking", icon: MapPin, id: "map" },
      { labelKey: "nav.employees", icon: IdCard, id: "employees" },
      { labelKey: "nav.trips", icon: Route, id: "trips" },
      { labelKey: "nav.fleet", icon: Bus, id: "fleet" },
      { labelKey: "nav.drivers", icon: User, id: "drivers" },
      { labelKey: "nav.reports", icon: FileText, id: "reports" },
      { labelKey: "nav.maintenance", icon: Wrench, id: "maintenance" },
      { labelKey: "nav.analytics", icon: BarChart3, id: "analytics" },
      { labelKey: "nav.messages", icon: MessageSquare, id: "messages" },
      { labelKey: "nav.notifications", icon: Bell, id: "notifications" },
    ],
  },
};

interface Props {
  children: (activeTab: string, setTab: (tab: string) => void) => React.ReactNode;
}

const statusColor: Record<ConnectionStatus, string> = {
  connected: "bg-success",
  connecting: "bg-warning",
  reconnecting: "bg-warning",
  disconnected: "bg-destructive",
};

const DashboardLayout = ({ children }: Props) => {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [rt, setRt] = useState<ConnectionStatus>("disconnected");
  useEffect(() => onRealtimeStatus(setRt), []);

  if (!user) return null;
  const config = roleConfig[user.role];
  const RoleIcon = config.icon;
  const requested = params.get("tab") ?? "dashboard";
  const activeTab = config.nav.some((n) => n.id === requested) ? requested : "dashboard";
  const setActiveTab = (tab: string) => setParams(tab === "dashboard" ? {} : { tab }, { replace: false });

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const rtLabel = rt === "connected" ? t("common.live") : rt === "disconnected" ? t("common.offline") : t("common.reconnecting");

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Mobile overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[2400] bg-background/80 backdrop-blur-sm lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-[2500] lg:z-auto w-72 shrink-0 flex flex-col
        bg-sidebar border-r border-sidebar-border
        transform transition-transform duration-300 ease-in-out
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
      `}>
        {/* Logo */}
        <div className="flex items-center gap-3 px-6 py-5 border-b border-sidebar-border">
          <img src={evaLogo} alt="EVA Transport" className="h-10 w-auto rounded-lg" />
          <div className="min-w-0">
            <h1 className="font-display font-bold text-lg text-foreground">EVA Transport</h1>
            <p className="text-xs text-muted-foreground truncate">{t(config.labelKey)} {t("dash.portal")}</p>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden ml-auto text-muted-foreground" aria-label={t("common.close")}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
          {config.nav.map((item) => (
            <button
              key={item.id}
              onClick={() => { setActiveTab(item.id); setSidebarOpen(false); }}
              className={`sidebar-item w-full min-h-[44px] ${activeTab === item.id ? "active" : ""}`}
            >
              <item.icon className="w-5 h-5 shrink-0" />
              <span className="text-sm font-medium">{t(item.labelKey)}</span>
            </button>
          ))}
        </nav>

        {/* Bottom controls */}
        <div className="px-4 py-2 flex items-center gap-2">
          <LanguageSwitcher className="flex-1 justify-center" />
          <ThemeToggle />
        </div>

        {/* User */}
        <div className="px-4 py-4 border-t border-sidebar-border">
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center">
              <RoleIcon className="w-4 h-4 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{user.name}</p>
              <p className="text-xs text-muted-foreground truncate">{t(config.labelKey)}{user.companyName ? ` · ${user.companyName}` : ""}</p>
            </div>
            <button
              onClick={() => navigate("/profile")}
              className="text-muted-foreground hover:text-primary transition-colors"
              title={t("nav.profile")}
              aria-label={t("nav.profile")}
            >
              <UserCircle className="w-4 h-4" />
            </button>
            <button onClick={handleLogout} className="text-muted-foreground hover:text-destructive transition-colors" aria-label="Logout" title="Logout">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Top bar */}
        <header className="sticky top-0 shrink-0 z-[2000] flex items-center gap-4 px-4 lg:px-8 py-4 border-b border-border bg-card/95 backdrop-blur-md">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-muted-foreground" aria-label="Menu">
            <Menu className="w-6 h-6" />
          </button>
          <h2 className="font-display font-semibold text-lg">
            {t(config.nav.find((n) => n.id === activeTab)?.labelKey || "nav.dashboard")}
          </h2>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-muted-foreground" title={rtLabel}>
              <span className={`w-2 h-2 rounded-full ${statusColor[rt]} ${rt === "connected" ? "animate-glow-pulse" : ""}`} /> {rtLabel}
            </span>
            <ThemeToggle />
            <NotificationDropdown role={user.role} onNavigate={setActiveTab} />
          </div>
        </header>

        {/* Content */}
        <div className="relative z-0 flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 lg:p-8">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            {children(activeTab, setActiveTab)}
          </motion.div>
        </div>
      </main>
    </div>
  );
};

export default DashboardLayout;
