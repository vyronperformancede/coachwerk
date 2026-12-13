import { Bell, CalendarDays, ClipboardCheck, CreditCard, Dumbbell, FileSignature, ListChecks, MessageCircle, User } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { loadNotifications } from "@/server/notifications";
import { markAllNotificationsReadAction, openNotificationAction } from "@/server/notification-actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";

const icons = { checkin: ClipboardCheck, appointment: CalendarDays, training: Dumbbell, contract: FileSignature, payment: CreditCard, client: User, task: ListChecks, message: MessageCircle, system: Bell } as const;

/** Benachrichtigungszentrale (Team und Kunden). Texte über Übersetzungsschlüssel. */
export async function NotificationList() {
  const { t, locale } = await getT();
  const items = await loadNotifications();
  const unread = items.filter((n) => !n.read_at).length;
  const fmt = (p: Record<string, unknown>) => {
    const date = typeof p.date === "string" ? (p.date.length > 10 ? formatDateTime(`${p.date.replace(" ", "T")}:00Z`, locale, "UTC") : formatDate(p.date, locale)) : "";
    // Alle einfachen Werte weitergeben (count, coach, course, package, title, years …), sonst bleibt z. B. „{count}“ stehen
    const rest = Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v === "string" || typeof v === "number")) as Record<string, string | number>;
    return { ...rest, name: typeof p.name === "string" ? p.name : "", date };
  };
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t("notifications.title")} description={t("notifications.subtitle")} actions={unread > 0 && (
        <form action={markAllNotificationsReadAction}><Button type="submit" variant="secondary">{t("notifications.markAll")}</Button></form>
      )} />
      <Card>
        {items.length === 0 ? <EmptyState icon={<Bell className="size-5" />} title={t("notifications.empty")} text={t("notifications.emptyText")} /> : (
          <ul className="divide-y divide-line">
            {items.map((n) => {
              const Icon = icons[n.category as keyof typeof icons] ?? Bell;
              return (
                <li key={n.id}>
                  <form action={openNotificationAction}>
                    <input type="hidden" name="id" value={n.id} />
                    <button type="submit" className={`flex min-h-14 w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-2 ${n.read_at ? "text-fg-2" : "text-fg"}`}>
                      <Icon className={`mt-0.5 size-4 shrink-0 ${n.read_at ? "text-fg-3" : "text-gold"}`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm ${n.read_at ? "" : "font-medium"}`}>{t(`notifications.types.${n.type_key}` as MessageKey, fmt(n.params as Record<string, unknown>))}</span>
                        <span className="block text-xs text-fg-3">{formatDateTime(n.created_at, locale)}</span>
                      </span>
                      {!n.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-gold" aria-label={t("notifications.markRead")} />}
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
