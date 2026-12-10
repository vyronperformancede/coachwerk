"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowLeft, BarChart3, Bell, BookOpen, Workflow, CreditCard, Wallet, FileSignature, Footprints, ListTodo, ClipboardCheck, Dumbbell, Home, Salad, LayoutDashboard, ListChecks, LogOut, Menu, MessageCircle, CalendarDays, Settings, ShieldCheck, TrendingUp, UserPlus, Users, UsersRound, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { Logo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import type { NavItem } from "./nav-config";
import { brand } from "@/config/brand";

const icons = { ArrowLeft, BarChart3, BookOpen, CreditCard, Wallet, Workflow, FileSignature, CalendarDays, MessageCircle, Footprints, ListTodo, TrendingUp, ClipboardCheck, Dumbbell, Home, Salad, LayoutDashboard, ListChecks, Settings, ShieldCheck, UserPlus, Users, UsersRound } as const;

function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { t } = useT();
  return (
    <ul className="space-y-0.5">
      {items.map((item) => {
        const Icon = icons[item.icon as keyof typeof icons] ?? LayoutDashboard;
        const root = item.href === "/app" || item.href === "/kunde";
        const active = root ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <li key={item.href}>
            <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
                active ? "bg-surface-2 text-fg" : "text-fg-2 hover:bg-surface hover:text-fg",
              )}>
              <Icon className={cn("size-[18px]", active ? "text-gold" : "")} aria-hidden />
              <span className="flex-1">{t(item.label)}</span>
              {item.badge ? (
                <span className="min-w-5 rounded-full bg-gold px-1.5 text-center text-xs font-semibold leading-5 text-on-gold">
                  <span aria-hidden>{item.badge > 99 ? "99+" : item.badge}</span>
                  <span className="sr-only"> {t("messages.unread", { count: item.badge })}</span>
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function NotificationBell({ href, count }: { href: string; count: number }) {
  const { t } = useT();
  return (
    <Link href={href} className="relative flex size-11 items-center justify-center rounded-lg text-fg-2 hover:bg-surface hover:text-fg"
      aria-label={count > 0 ? `${t("notifications.open")} – ${t("notifications.unread", { count })}` : t("notifications.open")}>
      <Bell className="size-5" aria-hidden />
      {count > 0 && <span className="absolute right-1.5 top-1.5 min-w-4 rounded-full bg-gold px-1 text-center text-[10px] font-semibold leading-4 text-on-gold" aria-hidden>{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}

export function AppShell({
  items, userName, orgName, children, poweredBy, notifications,
}: { items: NavItem[]; userName: string; orgName: string; children: ReactNode; poweredBy?: boolean; notifications?: { href: string; count: number } }) {
  const [open, setOpen] = useState(false);
  const { t } = useT();
  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-4 pb-4 pt-5">
        <div className="flex items-center justify-between gap-2">
          <Logo compact />
          {notifications && <span className="hidden lg:block"><NotificationBell {...notifications} /></span>}
        </div>
        <p className="mt-4 truncate text-xs font-medium uppercase tracking-wider text-fg-3" title={orgName}>{orgName}</p>
      </div>
      <nav aria-label="Hauptnavigation" className="flex-1 overflow-y-auto px-3">
        <NavLinks items={items} onNavigate={() => setOpen(false)} />
      </nav>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-3 px-2 py-2">
          <Avatar name={userName} size={32} />
          <span className="min-w-0 flex-1 truncate text-sm">{userName}</span>
          <form action="/auth/signout" method="post">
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

      <header className="print:!hidden sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/95 px-4 backdrop-blur lg:hidden">
        <Logo compact />
        <span className="flex items-center gap-1">
        {notifications && <NotificationBell {...notifications} />}
        <button type="button" onClick={() => setOpen(true)} className="flex size-11 items-center justify-center rounded-lg text-fg-2 hover:text-fg" aria-expanded={open} aria-controls="mobile-nav">
          <Menu className="size-5" aria-hidden />
          <span className="sr-only">{t("common.openMenu")}</span>
        </button>
        </span>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" id="mobile-nav">
          <button type="button" className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} aria-label={t("common.closeMenu")} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-bg-2">
            <button type="button" onClick={() => setOpen(false)} className="absolute right-2 top-3 flex size-11 items-center justify-center text-fg-2">
              <X className="size-5" aria-hidden />
              <span className="sr-only">{t("common.closeMenu")}</span>
            </button>
            {sidebar}
          </div>
        </div>
      )}

      <main id="main" className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">{children}</main>
    </div>
  );
}
