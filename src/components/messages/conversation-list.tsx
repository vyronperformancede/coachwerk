"use client";

import Link from "next/link";
import { BellOff, Megaphone, MessageCircle, Users } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Avatar } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { intlTag } from "@/i18n/config";

export interface ConversationListItem {
  id: string;
  kind: "direct" | "group" | "announcement";
  title: string;
  lastMessageAt: string | null;
  unread: number;
  muted: boolean;
  memberCount: number;
  preview: { kind: string; body: string | null; deleted: boolean; mine: boolean } | null;
  /** M14: Ampel, wenn der Kunde auf eine Antwort wartet (nur Coach-Liste). */
  waiting?: { light: "ok" | "soon" | "late"; hours: number } | null;
}

export function shortTime(iso: string, locale: string, tz: string, now: number) {
  const d = new Date(iso);
  const tag = intlTag(locale);
  const sameDay = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d) === new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
  return new Intl.DateTimeFormat(tag, sameDay ? { timeStyle: "short", timeZone: tz } : { day: "2-digit", month: "2-digit", timeZone: tz }).format(d);
}

export function ConversationList({ items, basePath, activeId, tz, now }: {
  items: ConversationListItem[]; basePath: string; activeId?: string; tz: string; now: number;
}) {
  const { t, locale } = useT();
  return (
    <ul className="divide-y divide-line" aria-label={t("messages.title")}>
      {items.map((c) => {
        const Icon = c.kind === "announcement" ? Megaphone : c.kind === "group" ? Users : MessageCircle;
        const preview = !c.preview
          ? t("messages.preview.none")
          : c.preview.deleted
            ? t("messages.preview.deleted")
            : c.preview.kind === "text" || c.preview.kind === "system"
              ? c.preview.body ?? ""
              : t(`messages.preview.${c.preview.kind}` as MessageKey);
        return (
          <li key={c.id}>
            <Link href={`${basePath}/${c.id}`} aria-current={c.id === activeId ? "page" : undefined}
              className={cn("flex min-h-16 items-center gap-3 px-3 py-3 transition-colors hover:bg-surface-2", c.id === activeId && "bg-surface-2")}>
              {c.kind === "direct" ? <Avatar name={c.title || "?"} size={40} /> : (
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-bg-2 text-gold"><Icon className="size-[18px]" aria-hidden /></span>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className={cn("truncate text-sm", c.unread ? "font-semibold text-fg" : "font-medium text-fg")}>{c.title}</span>
                  {c.kind !== "direct" && <span className="shrink-0 text-xs text-fg-3">{t(`messages.kinds.${c.kind}`)}</span>}
                  {c.muted && <BellOff className="size-3.5 shrink-0 text-fg-3" aria-label={t("messages.muted")} />}
                </span>
                <span className={cn("block truncate text-sm", c.unread ? "text-fg" : "text-fg-2")}>
                  {c.preview?.mine && !c.preview.deleted ? t("messages.preview.you") : ""}{preview}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                {c.lastMessageAt && <span className="text-xs text-fg-3">{shortTime(c.lastMessageAt, locale, tz, now)}</span>}
                {c.waiting && (
                  <span className="inline-flex items-center gap-1 text-xs text-fg-3" data-testid="reply-light" title={t(`coachTools.reply.light.${c.waiting.light}`)}>
                    <span aria-hidden className={cn("size-2 rounded-full", c.waiting.light === "late" ? "bg-danger" : c.waiting.light === "soon" ? "bg-warning" : "bg-success")} />
                    <span className="sr-only">{t(`coachTools.reply.light.${c.waiting.light}`)} · </span>{t("coachTools.reply.waiting", { h: c.waiting.hours })}
                  </span>
                )}
                {c.unread > 0 && (
                  <span className="min-w-5 rounded-full bg-gold px-1.5 text-center text-xs font-semibold leading-5 text-on-gold">
                    <span aria-hidden>{c.unread > 99 ? "99+" : c.unread}</span><span className="sr-only"> {t("messages.unread", { count: c.unread })}</span>
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
