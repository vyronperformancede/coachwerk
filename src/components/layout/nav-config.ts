import type { MessageKey } from "@/i18n/translate";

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
  /** Zähler-Badge (z. B. ungelesene Nachrichten), wird im Layout gesetzt. */
  badge?: number;
}

/**
 * Nur tatsächlich implementierte Module erscheinen in der Navigation
 * (keine funktionslosen Menüpunkte). Neue Module hier ergänzen.
 */
export const coachNav: NavItem[] = [
  { href: "/app", label: "nav.dashboard", icon: "LayoutDashboard" },
  { href: "/app/kunden", label: "nav.clients", icon: "Users" },
  { href: "/app/interessenten", label: "nav.leads", icon: "UserPlus", permission: "leads.manage", feature: "crm" },
  { href: "/app/vertraege", label: "nav.contracts", icon: "FileSignature", permission: "contracts.manage", feature: "crm" },
  { href: "/app/zahlungen", label: "nav.payments", icon: "Wallet", permission: "payments.view", feature: "payments" },
  { href: "/app/training", label: "nav.training", icon: "Dumbbell" },
  { href: "/app/live", label: "nav.live", icon: "Activity", permission: "training.manage" },
  { href: "/app/ernaehrung", label: "nav.nutrition", icon: "Salad", feature: "nutrition" },
  { href: "/app/vorlagen", label: "nav.templateLibrary", icon: "LibraryBig", permission: "training.manage", feature: "templates" },
  { href: "/app/nachrichten", label: "nav.messages", icon: "MessageCircle", permission: "messages.use" },
  { href: "/app/kalender", label: "nav.calendar", icon: "CalendarDays", permission: "calendar.manage", feature: "calendar" },
  { href: "/app/check-ins", label: "nav.checkins", icon: "ClipboardCheck", permission: "checkins.manage" },
  { href: "/app/berichte", label: "nav.weeklyReports", icon: "FileText", permission: "progress.view" },
  { href: "/app/kundenbindung", label: "nav.retention", icon: "HeartHandshake", permission: "clients.manage" },
  { href: "/app/assessments", label: "nav.assessments", icon: "Gauge", permission: "training.manage" },
  { href: "/app/videos", label: "nav.videos", icon: "Film" },
  { href: "/app/kunden/gruppen", label: "nav.groups", icon: "Group" },
  { href: "/app/community", label: "nav.community", icon: "MessagesSquare" },
  { href: "/app/challenges", label: "nav.challenges", icon: "Trophy" },
  { href: "/app/aufgaben", label: "nav.tasks", icon: "ListChecks" },
  { href: "/app/bibliothek", label: "nav.library", icon: "BookOpen" },
  { href: "/app/kurse", label: "nav.courses", icon: "GraduationCap", permission: "library.manage" },
  { href: "/app/studio", label: "nav.studio", icon: "MapPin", permission: "studio.checkin" },
  { href: "/app/import", label: "nav.dataImport", icon: "FileUp", permission: "clients.manage" },
  { href: "/app/statistiken", label: "nav.reports", icon: "BarChart3", permission: "reports.view", feature: "analytics" },
  { href: "/app/automatisierungen", label: "nav.automations", icon: "Workflow", permission: "automations.manage", feature: "automations" },
  { href: "/app/integrationen", label: "nav.integrations", icon: "Webhook", permission: "organization.manage", feature: "integrations" },
  { href: "/app/website", label: "nav.website", icon: "Globe", permission: "organization.manage" },
  { href: "/app/anfragen", label: "nav.coachRequests", icon: "Inbox", permission: "leads.manage", feature: "marketplace" },
  { href: "/app/steckbrief", label: "nav.listing", icon: "IdCard", permission: "organization.manage", feature: "marketplace" },
  { href: "/app/team", label: "nav.team", icon: "UsersRound", permission: "team.view" },
  { href: "/app/datenschutz", label: "nav.privacyRequests", icon: "ShieldCheck", permission: "privacy.manage" },
  { href: "/app/empfehlen", label: "nav.referral", icon: "Gift", ownerOnly: true, flag: "referral.program" },
  { href: "/app/support", label: "nav.support", icon: "LifeBuoy" },
  { href: "/app/einstellungen", label: "nav.settings", icon: "Settings" },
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
  { href: "/kunde/aktivitaeten", label: "nav.activities", icon: "Footprints", personal: true },
  { href: "/kunde/erfolge", label: "nav.achievements", icon: "Medal", personal: true },
  { href: "/kunde/kalender", label: "nav.calendar", icon: "CalendarDays", feature: "calendar" },
  { href: "/kunde/dokumente", label: "nav.documents", icon: "BookOpen" },
  { href: "/kunde/kurse", label: "nav.courses", icon: "GraduationCap" },
  { href: "/kunde/studio", label: "nav.studio", icon: "QrCode" },
  { href: "/kunde/laborwerte", label: "nav.labValues", icon: "FlaskConical", feature: "lab_values" },
  { href: "/kunde/zyklus", label: "nav.cycle", icon: "CalendarHeart", feature: "cycle_tracking" },
  { href: "/kunde/vertrag", label: "nav.contract", icon: "FileSignature", feature: "crm" },
  { href: "/kunde/zahlungen", label: "nav.payments", icon: "Wallet", feature: "payments" },
  { href: "/kunde/coach-finden", label: "nav.coachFinder", icon: "UserSearch", personal: true, personalOnly: true, feature: "coach_finder" },
  { href: "/kunde/abo", label: "nav.myPlan", icon: "CreditCard", personal: true, personalOnly: true },
  { href: "/kunde/empfehlen", label: "nav.referral", icon: "Gift", personal: true, personalOnly: true, flag: "referral.program" },
  { href: "/kunde/einstellungen", label: "nav.settings", icon: "Settings", personal: true },
];
