import {
  AlertTriangle, BarChart3, Bell, CheckCircle, Clock, Eye, Map, MapPin, MessageSquare, Navigation, Package, Route,
  type LucideIcon,
} from "lucide-react";
import type { TranslationKey } from "@/contexts/LanguageContext";
import type { UserRole } from "@/contexts/AuthContext";

/** The roles that have public intro + feature pages. There is no admin public page (Part 0.1). */
export const PUBLIC_ROLES: readonly UserRole[] = ["worker", "bus-driver", "truck-driver"];
export const isPublicRole = (r: string | undefined): r is UserRole => !!r && (PUBLIC_ROLES as readonly string[]).includes(r);

/** Which demo a feature page shows. The demo components themselves are built in Part 2. */
export type DemoId =
  | "arrival" | "arrival-countdown" | "arrival-timeline" | "quick-message" | "stop-request" | "report-flow"
  | "pickup-run" | "pickup-schedule" | "planned-vs-actual" | "status-broadcast" | "quick-message-driver" | "follow-mode"
  | "delivery-run" | "delivery-checkpoints" | "report-flow-truck" | "quick-message-truck" | "delivery-cargo" | "follow-mode-truck"
  | "fleet-map" | "planned-route" | "analytics" | "alerts";

export interface FeatureDef {
  slug: string;
  /** null = one of the 4 landing-page features (/feature/:slug). */
  role: UserRole | null;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  icon: LucideIcon;
  demo: DemoId;
  bullets: TranslationKey[];
}

const bullets = (prefix: string) => [1, 2, 3].map((n) => `${prefix}.${n}` as TranslationKey);
const role = (r: UserRole, short: "worker" | "bus" | "truck", list: [string, string, LucideIcon, DemoId][]): FeatureDef[] =>
  list.map(([slug, key, icon, demo]) => ({
    slug, role: r, icon, demo,
    titleKey: `role.${short}.${key}` as TranslationKey,
    descKey: `role.${short}.${key}.desc` as TranslationKey,
    bullets: bullets(`fb.${short}.${slug}`),
  }));

/** The 6 features of each role, in the order of the cards on /intro/:role. */
export const ROLE_FEATURES: FeatureDef[] = [
  ...role("worker", "worker", [
    ["live-bus-tracking", "f1", Map, "arrival"],
    ["routes-arrivals", "f2", Route, "arrival-countdown"],
    ["quick-messages", "f3", MessageSquare, "quick-message"],
    ["stop-request", "f4", MapPin, "stop-request"],
    ["smart-notifications", "f5", Bell, "arrival-timeline"],
    ["report-problems", "f6", AlertTriangle, "report-flow"],
  ]),
  ...role("bus-driver", "bus", [
    ["worker-locations", "f1", Eye, "pickup-run"],
    ["planned-route", "f2", Route, "planned-vs-actual"],
    ["pickup-schedule", "f3", Clock, "pickup-schedule"],
    ["bus-status", "f4", AlertTriangle, "status-broadcast"],
    ["team-chat", "f5", MessageSquare, "quick-message-driver"],
    ["navigation", "f6", Navigation, "follow-mode"],
  ]),
  ...role("truck-driver", "truck", [
    ["delivery-route", "f1", Route, "delivery-run"],
    ["checkpoint-status", "f2", CheckCircle, "delivery-checkpoints"],
    ["traffic-report", "f3", AlertTriangle, "report-flow-truck"],
    ["office-chat", "f4", MessageSquare, "quick-message-truck"],
    ["cargo", "f5", Package, "delivery-cargo"],
    ["route-guidance", "f6", Navigation, "follow-mode-truck"],
  ]),
];

/** The 4 features on the landing page. */
export const LANDING_FEATURES: FeatureDef[] = ([
  ["tracking", MapPin, "fleet-map"],
  ["routing", Route, "planned-route"],
  ["analytics", BarChart3, "analytics"],
  ["alerts", Bell, "alerts"],
] as [string, LucideIcon, DemoId][]).map(([slug, icon, demo]) => ({
  slug, role: null, icon, demo,
  titleKey: `feature.${slug}` as TranslationKey,
  descKey: `feature.${slug}.desc` as TranslationKey,
  bullets: bullets(`fb.landing.${slug}`),
}));

export const featuresOf = (r: UserRole) => ROLE_FEATURES.filter((f) => f.role === r);

export const featurePath = (f: FeatureDef) => (f.role ? `/feature/${f.role}/${f.slug}` : `/feature/${f.slug}`);

/** Finds the feature for /feature/:role/:slug, or for /feature/:slug when role is undefined. */
export const findFeature = (roleParam: string | undefined, slug: string | undefined): FeatureDef | undefined =>
  roleParam === undefined
    ? LANDING_FEATURES.find((f) => f.slug === slug)
    : isPublicRole(roleParam) ? ROLE_FEATURES.find((f) => f.role === roleParam && f.slug === slug) : undefined;
