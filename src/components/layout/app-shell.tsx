"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { unsubscribePushBeforeLogout } from "@/components/pwa/push-toggle";
import { Palmtree, ArrowLeft, BarChart3, Building2, Lock, ScrollText, Bell, BookOpen, Workflow, CreditCard, Wallet, FileSignature, Footprints, ListTodo, ClipboardCheck, Dumbbell, Home, Salad, LayoutDashboard, ListChecks, LogOut, Menu, MessageCircle, CalendarDays, Settings, ShieldCheck, LifeBuoy, TrendingUp, UserPlus, Users, UsersRound, X, FileText, HeartHandshake, Gauge, Route, MessageSquareHeart, Film, Group, MessagesSquare, Trophy, FileUp, Webhook, Activity, Globe, GraduationCap, MapPin, QrCode, FlaskConical, CalendarHeart, IdCard, UserSearch, Inbox, Star, Gift, TicketPercent, CircleHelp, Medal, LibraryBig, Link2, ChevronRight, Timer, Palette, HeartPulse, Lightbulb, Compass, Sun, Baby, Crown, Handshake, MessageCircleQuestion, Eye, Sparkles, Undo2, Megaphone, ListOrdered, Newspaper, Repeat, KeyRound } from "lucide-react";
import { useT } from "@/i18n/client";
import { Logo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { allNavGroups, groupsIn, navHelpKey, type NavGroup, type NavItem } from "./nav-config";
import type { MessageKey } from "@/i18n/translate";
import { brand } from "@/config/brand";
import { helpHrefFor } from "@/content/help/registry";
import { GlobalSearch, SearchButton } from "./global-search";
import { TourGuide } from "./tour-guide";
import type { TourKind } from "@/lib/tour";

export const navIcons = { Palmtree, ArrowLeft, BarChart3, Building2, Lock, ScrollText, BookOpen, CreditCard, Wallet, Workflow, FileSignature, CalendarDays, MessageCircle, Footprints, ListTodo, TrendingUp, ClipboardCheck, Dumbbell, Home, Salad, LayoutDashboard, ListChecks, Settings, ShieldCheck, LifeBuoy, UserPlus, Users, UsersRound, FileText, HeartHandshake, Gauge, Route, MessageSquareHeart, Film, Group, MessagesSquare, Trophy, FileUp, Webhook, Activity, Globe, GraduationCap, MapPin, QrCode, FlaskConical, CalendarHeart, IdCard, UserSearch, Inbox, Star, Gift, TicketPercent, Medal, LibraryBig, Link2, Timer, Palette, HeartPulse, Lightbulb, Compass, Sun, Baby, Crown, Handshake, MessageCircleQuestion, Eye, Sparkles, Undo2, Megaphone, ListOrdered, Newspaper, Repeat, KeyRound } as const;

/** Upgrade-Hinweis für gesperrte Menüpunkte (Tarif nicht enthalten). Gibt nichts frei – nur Information und Link. */
function UpgradeDialog({ item, onClose, onNavigate }: { item: NavItem; onClose: () => void; onNavigate?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useT();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const lock = item.locked!;
  const feature = t(item.label);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="upgrade-title" aria-describedby="upgrade-body" data-testid="upgrade-dialog"
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}
      className="m-auto w-[min(440px,calc(100vw-2rem))] rounded-xl border border-gold/40 bg-surface p-0 text-fg backdrop:bg-black/70">
      <div className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-bg-2 text-gold">
            <Lock className="size-5" aria-hidden />
          </span>
          <button type="button" onClick={() => ref.current?.close()} className="-mr-2 -mt-2 flex size-11 items-center justify-center rounded-lg text-fg-2 hover:bg-surface-2 hover:text-fg" aria-label={t("common.close")}>
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <h2 id="upgrade-title" className="text-lg font-semibold">{t("upgradeHint.title", { feature })}</h2>
        <p id="upgrade-body" className="text-sm text-fg-2">{t("upgradeHint.body", { plan: lock.planName })}</p>
        <p className="rounded-lg border border-line bg-bg-2 px-3 py-2 text-sm">
          <span className="text-fg-2">{t("upgradeHint.includes", { plan: lock.planName })}</span>{" "}
          <span className="text-fg">{t(`billing.features.${lock.feature}` as MessageKey)}</span>
        </p>
        {lock.canUpgrade ? (
          <Link href={lock.href ?? `/app/einstellungen/abo?funktion=${encodeURIComponent(lock.feature)}`}
            onClick={() => { ref.current?.close(); onNavigate?.(); }}
            className="flex min-h-11 w-full items-center justify-center rounded-lg bg-gold px-4 text-sm font-semibold text-on-gold hover:opacity-90">
            {t("upgradeHint.cta")}
          </Link>
        ) : (
          <p className="text-sm text-fg-2">{t("upgradeHint.askOwner")}</p>
        )}
      </div>
    </dialog>
  );
}

// Nur ganze Pfadsegmente: „/app/kunden“ darf nicht auf „/app/kundenbindung“ passen
const isActive = (href: string, pathname: string) => (href === "/app" || href === "/kunde" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
const domId = (href: string) => href.replace(/[^a-z0-9]+/gi, "-");

/** Ein Menüpunkt; im Coach-Menü mit „?“, das eine Kurzerklärung direkt darunter aufklappt (kein seitliches Overlay). */
function NavRow({ item, onNavigate, onLocked, help }: {
  item: NavItem; onNavigate?: () => void; onLocked: (item: NavItem) => void;
  help?: { open: boolean; toggle: () => void };
}) {
  const pathname = usePathname();
  const { t } = useT();
  const Icon = navIcons[item.icon as keyof typeof navIcons] ?? LayoutDashboard;
  const label = t(item.label);
  const helpId = `nav-help-${domId(item.href)}`;
  const helpOpen = Boolean(help?.open);
  // Aufgeklappte Erklärung ganz sichtbar machen (Menü scrollt nur senkrecht)
  useEffect(() => {
    if (helpOpen) document.getElementById(helpId)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [helpOpen, helpId]);
  const row = item.locked ? (
    <button type="button" onClick={() => onLocked(item)} data-locked={item.locked.feature}
      aria-haspopup="dialog" aria-label={`${label} – ${t("upgradeHint.locked", { plan: item.locked.planName })}`}
      className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 text-left text-sm text-fg-3 transition-colors hover:bg-surface hover:text-fg-2">
      <Icon className="size-[18px] shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-gold/40 text-gold" title={item.locked.planName} aria-hidden>
        <Lock className="size-3" />
      </span>
    </button>
  ) : (() => {
    const active = isActive(item.href, pathname);
    return (
      <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
          active ? "bg-surface-2 text-fg" : "text-fg-2 hover:bg-surface hover:text-fg",
        )}>
        <Icon className={cn("size-[18px] shrink-0", active ? "text-gold" : "")} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {item.badge ? (
          <span className="min-w-5 rounded-full bg-gold px-1.5 text-center text-xs font-semibold leading-5 text-on-gold">
            <span aria-hidden>{item.badge > 99 ? "99+" : item.badge}</span>
            <span className="sr-only"> {t("messages.unread", { count: item.badge })}</span>
          </span>
        ) : null}
      </Link>
    );
  })();
  if (!help) return <li>{row}</li>;
  return (
    <li className="group/row">
      <div className="flex items-center">
        {row}
        <button type="button" onClick={help.toggle} aria-expanded={help.open} aria-controls={helpId} data-testid="nav-help"
          aria-label={t("navMenu.helpToggle", { item: label })} title={t("navMenu.helpToggle", { item: label })}
          className={cn(
            "flex h-11 w-8 shrink-0 items-center justify-center rounded-lg transition-opacity hover:text-gold focus-visible:opacity-100",
            help.open ? "text-gold" : "text-fg-3 pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100",
          )}>
          <CircleHelp className="size-4" aria-hidden />
        </button>
      </div>
      {help.open && (
        <div id={helpId} role="note" className="mb-2 ml-9 mr-1 mt-1 rounded-lg border border-gold/40 bg-surface px-3 py-2.5 text-[13px] leading-snug text-fg-2">
          <p>{t(navHelpKey(item.label, item.href))}</p>
          <a href={helpHrefFor(item.href)} target="_blank" rel="noopener" onClick={onNavigate}
            className="mt-1.5 inline-flex min-h-8 items-center gap-1 font-medium text-gold hover:underline">
            {t("navMenu.helpMore")} <span aria-hidden>→</span>
          </a>
        </div>
      )}
    </li>
  );
}

const NAV_GROUPS_KEY = "cw-nav-groups";

/**
 * Menü (Coach-Portal und Kunden-App): Hauptpunkte, aufklappbare Gruppen und
 * feste Punkte unten. Die Gruppe der aktuellen Seite ist immer offen; geöffnete Gruppen merkt sich das Gerät.
 */
function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { t } = useT();
  const [upgrade, setUpgrade] = useState<NavItem | null>(null);
  const [helpOpen, setHelpOpen] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<NavGroup[]>([]);
  // Die Gruppe der aktuellen Seite ist offen, bis sie auf dieser Seite bewusst zugeklappt wird
  const [closedHere, setClosedHere] = useState<string | null>(null);
  const grouped = items.some((i) => i.group);
  useEffect(() => {
    if (!grouped) return;
    try {
      const stored = JSON.parse(localStorage.getItem(NAV_GROUPS_KEY) ?? "[]");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- gespeicherter Zustand erst nach dem Hydrieren
      if (Array.isArray(stored)) setOpenGroups(stored.filter((g): g is NavGroup => (allNavGroups as readonly string[]).includes(g)));
    } catch { /* ungültiger Speicherinhalt: Standard */ }
  }, [grouped]);
  const toggleGroup = (g: NavGroup, open: boolean) => {
    const next = open ? openGroups.filter((x) => x !== g) : [...openGroups, g];
    setClosedHere(open ? `${pathname}|${g}` : null);
    setOpenGroups(next);
    try { localStorage.setItem(NAV_GROUPS_KEY, JSON.stringify(next)); } catch { /* privat/voll */ }
  };
  const row = (item: NavItem) => (
    <NavRow key={item.href} item={item} onNavigate={onNavigate} onLocked={setUpgrade}
      help={grouped ? { open: helpOpen === item.href, toggle: () => setHelpOpen((h) => (h === item.href ? null : item.href)) } : undefined} />
  );
  const dialog = upgrade && <UpgradeDialog item={upgrade} onClose={() => setUpgrade(null)} onNavigate={onNavigate} />;
  if (!grouped) return <><ul className="space-y-0.5">{items.map(row)}</ul>{dialog}</>;

  const main = items.filter((i) => !i.group);
  const footer = items.filter((i) => i.group === "footer");
  return (
    <>
      <ul className="space-y-0.5">{main.map(row)}</ul>
      {groupsIn(items).map((g) => {
        const list = items.filter((i) => i.group === g);
        if (list.length === 0) return null;
        const current = list.some((i) => !i.locked && isActive(i.href, pathname));
        const open = openGroups.includes(g) || (current && closedHere !== `${pathname}|${g}`);
        const attention = list.some((i) => i.badge);
        const id = `nav-group-${g}`;
        return (
          <div key={g} className="mt-2 border-t border-line pt-2 first-of-type:mt-3" data-nav-group={g}>
            <button type="button" onClick={() => toggleGroup(g, open)} aria-expanded={open} aria-controls={id}
              className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-[11px] font-semibold uppercase tracking-wider text-fg-3 hover:bg-surface hover:text-fg-2">
              <ChevronRight className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-90")} aria-hidden />
              <span className="min-w-0 flex-1 truncate">{t(`navMenu.groups.${g}` as MessageKey)}</span>
              {!open && attention && <span className="size-2 rounded-full bg-gold" title={t("navMenu.groupAttention")} />}
              {!open && <span className="rounded-full bg-surface-2 px-1.5 text-[11px] font-medium normal-case tracking-normal text-fg-2" aria-label={t("navMenu.groupCount", { count: list.length })}>{list.length}</span>}
            </button>
            {open && <ul id={id} className="mt-0.5 space-y-0.5">{list.map(row)}</ul>}
          </div>
        );
      })}
      {footer.length > 0 && <ul className="mt-2 space-y-0.5 border-t border-line pt-2">{footer.map(row)}</ul>}
      {dialog}
    </>
  );
}

/** Fokus-Abläufe mit eigener unterer Leiste (Workout-Tracker, Check-in-Formular) ohne Navigationsleiste. */
// Vollbild-Ansichten ohne untere Leiste (Training, Check-in, Chat-Verlauf – sonst verdeckt die Leiste das Eingabefeld)
const immersive = (path: string) => path.startsWith("/kunde/training/session") || /^\/kunde\/(check-ins|nachrichten)\/[^/]+/.test(path);

/** Untere Navigationsleiste für Smartphones (nur Einträge mit `bottom`). */
function BottomBar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const { t } = useT();
  const shown = items.filter((i) => i.bottom && !i.locked).slice(0, 5);
  if (shown.length === 0 || immersive(pathname)) return null;
  return (
    <nav aria-label={t("client.quick")} data-tour="quick" className="print:!hidden fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" data-testid="bottom-nav">
      <ul className="mx-auto flex max-w-2xl">
        {shown.map((item) => {
          const Icon = navIcons[item.icon as keyof typeof navIcons] ?? LayoutDashboard;
          const root = item.href === "/app" || item.href === "/kunde";
          const active = root ? pathname === item.href : isActive(item.href, pathname);
          return (
            <li key={item.href} className="flex-1">
              <Link href={item.href} aria-current={active ? "page" : undefined}
                className={cn("relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px]", active ? "text-gold" : "text-fg-2 hover:text-fg")}>
                <Icon className="size-5" aria-hidden />
                <span className="max-w-full truncate px-1">{t(item.label)}</span>
                {item.badge ? (
                  <span className="absolute right-[calc(50%-1.25rem)] top-1.5 min-w-4 rounded-full bg-gold px-1 text-center text-[10px] font-semibold leading-4 text-on-gold">
                    <span aria-hidden>{item.badge > 99 ? "99+" : item.badge}</span>
                    <span className="sr-only"> {t("messages.unread", { count: item.badge })}</span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function NotificationBell({ href, count }: { href: string; count: number }) {
  const { t } = useT();
  return (
    <Link href={href} data-tour="notifications" className="relative flex size-11 items-center justify-center rounded-lg text-fg-2 hover:bg-surface hover:text-fg"
      aria-label={count > 0 ? `${t("notifications.open")} – ${t("notifications.unread", { count })}` : t("notifications.open")}>
      <Bell className="size-5" aria-hidden />
      {count > 0 && <span className="absolute right-1.5 top-1.5 min-w-4 rounded-full bg-gold px-1 text-center text-[10px] font-semibold leading-4 text-on-gold" aria-hidden>{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}

/** „?“: führt zur passenden Anleitung im Hilfe-Center (neuer Tab, damit die Eingaben auf der Seite erhalten bleiben). */
function HelpLink({ pathname }: { pathname: string }) {
  const { t } = useT();
  return (
    <a href={helpHrefFor(pathname)} target="_blank" rel="noopener" data-testid="page-help" data-tour="help"
      className="flex size-11 items-center justify-center rounded-lg text-fg-2 hover:bg-surface hover:text-fg" title={t("site.help.pageHelp")}>
      <CircleHelp className="size-5" aria-hidden />
      <span className="sr-only">{t("site.help.pageHelp")}</span>
    </a>
  );
}

/** Laufender Tarif im Coach-Menü, mit Upgrade-Link, wenn ein höherer Tarif existiert. */
export interface ShellPlan { name: string; status: string; href?: string; upgrade?: boolean }

function PlanBox({ plan, onNavigate }: { plan: ShellPlan; onNavigate?: () => void }) {
  const { t } = useT();
  const active = ["active", "past_due"].includes(plan.status);
  return (
    <div className="mx-2 mb-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs" data-testid="menu-plan">
      <div className="flex items-center justify-between gap-2">
        <span className="text-fg-3">{t("billing.menuPlan")}</span>
        <span className={cn("rounded-full px-2 py-0.5 font-medium", active ? "bg-gold/15 text-gold" : "bg-bg-2 text-fg-2")}>
          {t(active ? "billing.activeBadge" : (`billing.statuses.${plan.status}` as MessageKey))}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium text-fg">{plan.name}</span>
        {plan.href && (
          <Link href={plan.href} onClick={onNavigate} className="shrink-0 font-medium text-gold hover:underline">
            {t(plan.upgrade ? "billing.upgrade" : "billing.choose")}
          </Link>
        )}
      </div>
    </div>
  );
}

/** Coach-Branding der Kunden-App: eigenes Logo bzw. App-Name statt A-I-1-Logo. */
export interface ShellBrand { name: string; logoSrc: string | null }

function ShellLogo({ custom, compact = false }: { custom?: ShellBrand; compact?: boolean }) {
  if (!custom) return <Logo compact={compact} />;
  return custom.logoSrc
    // eslint-disable-next-line @next/next/no-img-element -- öffentliche, bereits optimierte WebP-Datei des Coaches
    ? <img src={custom.logoSrc} alt={custom.name} data-testid="shell-brand-logo" className={cn("w-auto shrink-0 object-contain object-left", compact ? "h-9 max-w-[170px]" : "h-12 max-w-[200px]")} />
    : <span data-testid="shell-brand-name" className={cn("truncate font-semibold text-gold", compact ? "text-base" : "text-lg")}>{custom.name}</span>;
}

export function AppShell({
  items, userName, orgName, children, poweredBy, notifications, plan, search, tour, avatarSrc, customBrand,
}: {
  items: NavItem[]; userName: string; orgName: string; children: ReactNode; poweredBy?: boolean; notifications?: { href: string; count: number }; plan?: ShellPlan;
  /** Globale Suche (Coach-Portal bzw. Kunden-App) */
  search?: "coach" | "client";
  /** Einführungstour; `auto`: beim ersten Besuch der Startseite automatisch zeigen */
  tour?: { kind: TourKind; auto: boolean };
  /** eigenes Profilbild (signierte URL) */
  avatarSrc?: string | null;
  /** Coach-Branding (Business): ersetzt das Produktlogo in Seitenleiste und Kopfzeile */
  customBrand?: ShellBrand;
}) {
  const { t } = useT();
  const pathname = usePathname();
  // Mobilmenü gilt nur für die Seite, auf der es geöffnet wurde: Seitenwechsel (z. B. Zurück-Taste) schließt es; Escape ebenso
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (v: boolean) => setOpenOn(v ? pathname : null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenOn(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  const hasBottom = items.some((i) => i.bottom && !i.locked) && !immersive(pathname);
  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-4 pb-4 pt-5">
        <div className="flex items-center justify-between gap-2">
          <ShellLogo custom={customBrand} />
          {notifications && <span className="hidden lg:block"><NotificationBell {...notifications} /></span>}
        </div>
        <p className="mt-4 truncate text-xs font-medium uppercase tracking-wider text-fg-3" title={orgName}>{orgName}</p>
        {search && <SearchButton variant="sidebar" onOpen={() => setOpen(false)} />}
      </div>
      <nav aria-label={t("nav.mainNav")} data-tour="nav" className="flex-1 overflow-y-auto px-3">
        <NavLinks items={items} onNavigate={() => setOpen(false)} />
      </nav>
      <div className="border-t border-line p-3">
        {plan && <PlanBox plan={plan} onNavigate={() => setOpen(false)} />}
        <div className="flex items-center gap-3 px-2 py-2">
          <Avatar name={userName} src={avatarSrc} size={32} />
          <span className="min-w-0 flex-1 truncate text-sm">{userName}</span>
          <span className="hidden lg:block"><HelpLink pathname={pathname} /></span>
          <form action="/auth/signout" method="post" onSubmit={async (e) => {
            // Push-Abo dieses Geräts serverseitig entfernen, danach regulär abmelden (Clear-Site-Data leert den Browser-Speicher)
            const form = e.currentTarget;
            if (form.dataset.ready) return;
            e.preventDefault();
            await unsubscribePushBeforeLogout();
            form.dataset.ready = "1";
            form.requestSubmit();
          }}>
            <button type="submit" className="flex size-11 items-center justify-center rounded-lg text-fg-2 hover:bg-surface hover:text-fg" title={t("auth.logout")}>
              <LogOut className="size-[18px]" aria-hidden />
              <span className="sr-only">{t("auth.logout")}</span>
            </button>
          </form>
        </div>
        {poweredBy && <p className="px-2 pt-1 text-[10px] tracking-wider text-fg-3">{brand.poweredBy}</p>}
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-gold focus:px-4 focus:py-2 focus:text-on-gold">
        {t("common.skipToContent")}
      </a>
      <aside className="hidden print:!hidden border-r border-line bg-bg-2 lg:sticky lg:top-0 lg:block lg:h-dvh">{sidebar}</aside>

      <header data-shell-header className="print:!hidden sticky top-0 z-30 box-content flex h-14 items-center justify-between border-b border-line bg-bg/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
        <ShellLogo custom={customBrand} compact />
        <span className="flex items-center gap-1">
        {search && <SearchButton variant="icon" />}
        <HelpLink pathname={pathname} />
        {notifications && <NotificationBell {...notifications} />}
        <button type="button" onClick={() => setOpen(true)} data-tour="nav" className="flex size-11 items-center justify-center rounded-lg text-fg-2 hover:text-fg" aria-expanded={open} aria-controls="mobile-nav">
          <Menu className="size-5" aria-hidden />
          <span className="sr-only">{t("common.openMenu")}</span>
        </button>
        </span>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" id="mobile-nav">
          <button type="button" className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} aria-label={t("common.closeMenu")} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto border-r border-line bg-bg-2 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <button type="button" onClick={() => setOpen(false)} className="absolute right-2 top-[calc(0.75rem+env(safe-area-inset-top))] flex size-11 items-center justify-center text-fg-2">
              <X className="size-5" aria-hidden />
              <span className="sr-only">{t("common.closeMenu")}</span>
            </button>
            {sidebar}
          </div>
        </div>
      )}

      <main id="main" className={cn("min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8", hasBottom && "pb-24 lg:pb-8")}>{children}</main>
      <BottomBar items={items} />
      {search && <GlobalSearch items={items} area={search} />}
      {tour && <TourGuide kind={tour.kind} auto={tour.auto} />}
    </div>
  );
}
