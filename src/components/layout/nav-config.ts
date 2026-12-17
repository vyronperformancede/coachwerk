import type { MessageKey } from "@/i18n/translate";

/** Aufklappbare Gruppen des Coach-Menüs in fester Reihenfolge. */
export const navGroups = ["coaching", "content", "sales", "insights", "admin"] as const;
export type NavGroup = (typeof navGroups)[number];
export type NavSection = NavGroup | "footer";
/** Reihenfolge der Abschnitte: Hauptpunkte, Gruppen, unten. */
export const navSections = ["main", ...navGroups, "footer"] as const;
export const sectionOf = (item: { group?: NavSection }): (typeof navSections)[number] => item.group ?? "main";

/**
 * Gespeicherte Gruppen-Reihenfolge: Platzhalter-Pfade in `profiles.nav_order` (passen zum Pfadformat der Spalte,
 * keine echte Seite). Fehlende Gruppen folgen in Standardreihenfolge.
 */
export const GROUP_TOKEN_PREFIX = "/app/menue-gruppe/";
export const groupToken = (g: NavGroup) => `${GROUP_TOKEN_PREFIX}${g}`;
export function groupOrderFrom(order: readonly string[] | null | undefined): NavGroup[] {
  const saved = (order ?? []).filter((h) => h.startsWith(GROUP_TOKEN_PREFIX)).map((h) => h.slice(GROUP_TOKEN_PREFIX.length))
    .filter((g, i, a): g is NavGroup => (navGroups as readonly string[]).includes(g) && a.indexOf(g) === i);
  return [...saved, ...navGroups.filter((g) => !saved.includes(g))];
}

/** Sortiert Menüpunkte stabil nach Abschnitt (Reihenfolge innerhalb bleibt erhalten); Gruppen optional in eigener Reihenfolge. */
export function bySection<T extends { group?: NavSection }>(items: readonly T[], groups: readonly NavGroup[] = navGroups): T[] {
  return (["main", ...groups, "footer"] as const).flatMap((s) => items.filter((i) => sectionOf(i) === s));
}

/** Reihenfolge der Gruppen, wie sie in einer (bereits sortierten) Liste vorkommen. */
export function groupsIn(items: readonly { group?: NavSection }[]): NavGroup[] {
  const seen: NavGroup[] = [];
  for (const i of items) if (i.group && i.group !== "footer" && !seen.includes(i.group)) seen.push(i.group);
  return seen;
}

/** Schlüssel der Kurzerklärung hinter dem „?“ (navMenu.help.<label ohne "nav.">). */
export const navHelpKey = (label: MessageKey) => `navMenu.help.${label.slice(4)}` as MessageKey;

export interface NavItem {
  href: string;
  label: MessageKey;
  icon: string;
  /** Benötigte Berechtigung (Owner hat alle). */
  permission?: string;
  /** Benötigte Tarif-Funktion (siehe FEATURES in src/server/billing.ts). */
  feature?: string;
  /** Auf Smartphones zusätzlich in der unteren Navigationsleiste (max. 5). */
  bottom?: boolean;
  /** Kunden-App: auch im persönlichen Bereich eines Selbst-Trackers (ohne Coach) sichtbar. */
  personal?: boolean;
  /** Kunden-App: nur im persönlichen Bereich sichtbar (z. B. eigenes Abo). */
  personalOnly?: boolean;
  /**
   * Im Tarif nicht enthalten: Menüpunkt bleibt sichtbar, ist aber gesperrt und öffnet einen Upgrade-Hinweis.
   * Die Durchsetzung bleibt serverseitig (requireFeature) und per RLS unverändert.
   */
  locked?: { feature: string; planName: string; canUpgrade: boolean; href?: string };
  /** Nur bei aktivem globalem Schalter (feature_flags), z. B. Empfehlungsprogramm. */
  flag?: string;
  /** Coach-Portal: nur für Inhaber der Organisation. */
  ownerOnly?: boolean;
  /**
   * Coach-Portal: Menügruppe. Ohne Gruppe = Hauptpunkt (immer sichtbar), "footer" = immer sichtbar ganz unten,
   * sonst aufklappbare Gruppe. Die persönliche Reihenfolge gilt jeweils innerhalb des Abschnitts.
   */
  group?: NavSection;
  /** Zähler-Badge (z. B. ungelesene Nachrichten), wird im Layout gesetzt. */
  badge?: number;
}

/**
 * Nur tatsächlich implementierte Module erscheinen in der Navigation
 * (keine funktionslosen Menüpunkte). Neue Module hier ergänzen.
 */
export const coachNav: NavItem[] = [
  // Hauptpunkte (immer sichtbar)
  { href: "/app", label: "nav.dashboard", icon: "LayoutDashboard" },
  { href: "/app/kunden", label: "nav.clients", icon: "Users" },
  { href: "/app/nachrichten", label: "nav.messages", icon: "MessageCircle", permission: "messages.use" },
  { href: "/app/check-ins", label: "nav.checkins", icon: "ClipboardCheck", permission: "checkins.manage" },
  { href: "/app/kalender", label: "nav.calendar", icon: "CalendarDays", permission: "calendar.manage", feature: "calendar" },
  // Coaching
  { href: "/app/training", label: "nav.training", icon: "Dumbbell", group: "coaching" },
  { href: "/app/ernaehrung", label: "nav.nutrition", icon: "Salad", feature: "nutrition", group: "coaching" },
  { href: "/app/vorlagen", label: "nav.templateLibrary", icon: "LibraryBig", permission: "training.manage", feature: "templates", group: "coaching" },
  { href: "/app/live", label: "nav.live", icon: "Activity", permission: "training.manage", group: "coaching" },
  { href: "/app/assessments", label: "nav.assessments", icon: "Gauge", permission: "training.manage", group: "coaching" },
  { href: "/app/berichte", label: "nav.weeklyReports", icon: "FileText", permission: "progress.view", group: "coaching" },
  { href: "/app/aufgaben", label: "nav.tasks", icon: "ListChecks", group: "coaching" },
  // Inhalte & Community
  { href: "/app/videos", label: "nav.videos", icon: "Film", group: "content" },
  { href: "/app/bibliothek", label: "nav.library", icon: "BookOpen", group: "content" },
  { href: "/app/kurse", label: "nav.courses", icon: "GraduationCap", permission: "library.manage", group: "content" },
  { href: "/app/kunden/gruppen", label: "nav.groups", icon: "Group", group: "content" },
  { href: "/app/community", label: "nav.community", icon: "MessagesSquare", group: "content" },
  { href: "/app/challenges", label: "nav.challenges", icon: "Trophy", group: "content" },
  // Vertrieb & Finanzen
  { href: "/app/interessenten", label: "nav.leads", icon: "UserPlus", permission: "leads.manage", feature: "crm", group: "sales" },
  { href: "/app/anfragen", label: "nav.coachRequests", icon: "Inbox", permission: "leads.manage", feature: "marketplace", group: "sales" },
  { href: "/app/vertraege", label: "nav.contracts", icon: "FileSignature", permission: "contracts.manage", feature: "crm", group: "sales" },
  { href: "/app/zahlungen", label: "nav.payments", icon: "Wallet", permission: "payments.view", feature: "payments", group: "sales" },
  { href: "/app/website", label: "nav.website", icon: "Globe", permission: "organization.manage", group: "sales" },
  { href: "/app/branding", label: "nav.appBranding", icon: "Palette", permission: "organization.manage", feature: "branding", group: "sales" },
  { href: "/app/steckbrief", label: "nav.listing", icon: "IdCard", permission: "organization.manage", feature: "marketplace", group: "sales" },
  { href: "/app/empfehlen", label: "nav.referral", icon: "Gift", ownerOnly: true, flag: "referral.program", group: "sales" },
  // Auswertung
  { href: "/app/statistiken", label: "nav.reports", icon: "BarChart3", permission: "reports.view", feature: "analytics", group: "insights" },
  { href: "/app/umsatz", label: "nav.revenueCockpit", icon: "TrendingUp", permission: "payments.view", feature: "finance", group: "insights" },
  { href: "/app/kundenbindung", label: "nav.retention", icon: "HeartHandshake", permission: "clients.manage", group: "insights" },
  { href: "/app/automatisierungen", label: "nav.automations", icon: "Workflow", permission: "automations.manage", feature: "automations", group: "insights" },
  // Verwaltung
  { href: "/app/team", label: "nav.team", icon: "UsersRound", permission: "team.view", group: "admin" },
  { href: "/app/vertretung", label: "nav.substitution", icon: "Palmtree", feature: "team", group: "admin" },
  { href: "/app/studio", label: "nav.studio", icon: "MapPin", permission: "studio.checkin", group: "admin" },
  { href: "/app/import", label: "nav.dataImport", icon: "FileUp", permission: "clients.manage", group: "admin" },
  { href: "/app/integrationen", label: "nav.integrations", icon: "Webhook", permission: "organization.manage", feature: "integrations", group: "admin" },
  { href: "/app/datenschutz", label: "nav.privacyRequests", icon: "ShieldCheck", permission: "privacy.manage", group: "admin" },
  // Unten (immer sichtbar)
  { href: "/app/support", label: "nav.support", icon: "LifeBuoy", group: "footer" },
  { href: "/app/einstellungen", label: "nav.settings", icon: "Settings", group: "footer" },
];

export const clientNav: NavItem[] = [
  { href: "/kunde", label: "nav.home", icon: "Home", bottom: true, personal: true },
  { href: "/kunde/training", label: "nav.workout", icon: "Dumbbell", bottom: true, personal: true },
  { href: "/kunde/ernaehrung", label: "nav.nutrition", icon: "Salad", feature: "nutrition", bottom: true, personal: true },
  { href: "/kunde/fortschritt", label: "nav.progress", icon: "TrendingUp", bottom: true, personal: true },
  { href: "/kunde/nachrichten", label: "nav.messages", icon: "MessageCircle", bottom: true },
  { href: "/kunde/check-ins", label: "nav.checkins", icon: "ClipboardCheck" },
  { href: "/kunde/roadmap", label: "nav.roadmap", icon: "Route" },
  { href: "/kunde/berichte", label: "nav.weeklyReports", icon: "FileText" },
  { href: "/kunde/tests", label: "nav.assessments", icon: "Gauge" },
  { href: "/kunde/videos", label: "nav.videos", icon: "Film" },
  { href: "/kunde/gruppen", label: "nav.groups", icon: "Group" },
  { href: "/kunde/community", label: "nav.community", icon: "MessagesSquare" },
  { href: "/kunde/challenges", label: "nav.challenges", icon: "Trophy" },
  { href: "/kunde/feedback", label: "nav.feedback", icon: "MessageSquareHeart" },
  { href: "/kunde/aufgaben", label: "nav.tasks", icon: "ListChecks" },
  { href: "/kunde/gewohnheiten", label: "nav.habits", icon: "ListTodo", personal: true },
  { href: "/kunde/laufen", label: "nav.running", icon: "Timer", personal: true },
  { href: "/kunde/aktivitaeten", label: "nav.activities", icon: "Footprints", personal: true },
  { href: "/kunde/erfolge", label: "nav.achievements", icon: "Medal", personal: true },
  { href: "/kunde/kalender", label: "nav.calendar", icon: "CalendarDays", feature: "calendar" },
  { href: "/kunde/dokumente", label: "nav.documents", icon: "BookOpen" },
  { href: "/kunde/kurse", label: "nav.courses", icon: "GraduationCap" },
  { href: "/kunde/studio", label: "nav.studio", icon: "QrCode" },
  { href: "/kunde/laborwerte", label: "nav.labValues", icon: "FlaskConical", feature: "lab_values" },
  { href: "/kunde/erholung", label: "nav.recovery", icon: "HeartPulse", personal: true, flag: "module.recovery" },
  { href: "/kunde/zyklus", label: "nav.cycle", icon: "CalendarHeart", feature: "cycle_tracking", personal: true },
  { href: "/kunde/vertrag", label: "nav.contract", icon: "FileSignature", feature: "crm" },
  { href: "/kunde/zahlungen", label: "nav.payments", icon: "Wallet", feature: "payments" },
  { href: "/kunde/coach-finden", label: "nav.coachFinder", icon: "UserSearch", personal: true, personalOnly: true, feature: "coach_finder" },
  { href: "/kunde/abo", label: "nav.myPlan", icon: "CreditCard", personal: true, personalOnly: true },
  { href: "/kunde/empfehlen", label: "nav.referral", icon: "Gift", personal: true, personalOnly: true, flag: "referral.program" },
  { href: "/kunde/einstellungen", label: "nav.settings", icon: "Settings", personal: true },
];
