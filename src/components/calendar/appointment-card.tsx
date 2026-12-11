import Link from "next/link";
import { MapPin, Phone, Video } from "lucide-react";
import type { MessageKey, TranslateFn } from "@/i18n/translate";
import { Badge } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { intlTag } from "@/i18n/config";

export interface AppointmentRow {
  id: string; title: string; kind: string; status: string; starts_at: string; ends_at: string; location: string;
  clients: { first_name: string; last_name: string } | null;
}

export function timeRange(a: { starts_at: string; ends_at: string }, locale: string, tz: string) {
  const tag = intlTag(locale);
  const f = new Intl.DateTimeFormat(tag, { timeStyle: "short", timeZone: tz });
  return `${f.format(new Date(a.starts_at))}–${f.format(new Date(a.ends_at))}`;
}

export function AppointmentCard({ a, href, t, locale, tz, showDate, showClient = true }: {
  a: AppointmentRow; href: string; t: TranslateFn; locale: string; tz: string; showDate?: boolean; showClient?: boolean;
}) {
  const Icon = a.location === "video" ? Video : a.location === "phone" ? Phone : MapPin;
  const tag = intlTag(locale);
  const date = new Intl.DateTimeFormat(tag, { weekday: "short", day: "2-digit", month: "2-digit", timeZone: tz }).format(new Date(a.starts_at));
  return (
    <Link href={href} className={cn("block rounded-lg border border-line bg-bg-2 px-3 py-2 text-sm hover:border-gold/60", a.status === "cancelled" && "opacity-60")}>
      <span className="flex items-center gap-1.5 text-xs text-fg-2 tabular-nums">
        <Icon className="size-3.5 text-gold" aria-hidden />
        {showDate && <span>{date} ·</span>}
        {timeRange(a, locale, tz)}
      </span>
      <span className={cn("mt-0.5 block font-medium", a.status === "cancelled" && "line-through")}>{a.title}</span>
      {showClient && a.clients && <span className="block truncate text-xs text-fg-2">{a.clients.first_name} {a.clients.last_name}</span>}
      {a.status !== "scheduled" && <Badge className="mt-1" tone={a.status === "completed" ? "success" : a.status === "cancelled" ? "neutral" : "warning"}>{t(`calendar.statuses.${a.status}` as MessageKey)}</Badge>}
    </Link>
  );
}
