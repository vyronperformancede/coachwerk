"use client";
import { useState, useTransition } from "react";
import { CalendarSync, Copy, Check } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatDate } from "@/i18n/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { createCalendarFeedAction, deleteCalendarFeedAction } from "@/server/coach-tools-actions";

/** Kalender-Abo: geheimen Link erzeugen, kopieren oder abschalten. */
export function CalendarFeedCard({ activeSince }: { activeSince: string | null }) {
  const { t, locale } = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [active, setActive] = useState(activeSince);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  const create = () => start(async () => {
    const r = await createCalendarFeedAction();
    if (!r.ok) { setError(true); return; }
    setError(false);
    setUrl(`${window.location.origin}/api/kalender-abo/${r.token}.ics`);
    setActive(new Date().toISOString());
  });
  return (
    <Card id="kalender-abo" data-testid="calendar-feed">
      <CardHeader title={<span className="flex items-center gap-2"><CalendarSync className="size-4 text-gold" aria-hidden />{t("coachTools.feed.title")}</span>} description={t("coachTools.feed.text")} />
      <CardBody className="space-y-3">
        {url ? (
          <>
            <p className="text-sm text-fg-2">{t("coachTools.feed.copyHint")}</p>
            <div className="flex gap-2">
              <Input readOnly value={url} aria-label={t("coachTools.feed.title")} onFocus={(e) => e.currentTarget.select()} data-testid="calendar-feed-url" />
              <Button type="button" variant="secondary" onClick={async () => { await navigator.clipboard?.writeText(url).catch(() => {}); setCopied(true); }}>
                {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}<span className="sr-only sm:not-sr-only">{copied ? t("coachTools.feed.copied") : t("coachTools.feed.copy")}</span>
              </Button>
            </div>
            <a href={url.replace(/^https?:/, "webcal:")} className="inline-flex min-h-10 items-center text-sm text-gold hover:underline">{t("coachTools.feed.openApp")}</a>
          </>
        ) : active ? <p className="text-sm text-fg-2">{t("coachTools.feed.active", { date: formatDate(active.slice(0, 10), locale) })}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={pending} onClick={create}>{active ? t("coachTools.feed.renew") : t("coachTools.feed.create")}</Button>
          {active && (
            <Button type="button" size="sm" variant="secondary" disabled={pending}
              onClick={() => start(async () => { const r = await deleteCalendarFeedAction(); if (r.ok) { setActive(null); setUrl(null); } })}>{t("coachTools.feed.delete")}</Button>
          )}
        </div>
        {active && !url && <p className="text-xs text-fg-3">{t("coachTools.feed.renewHint")}</p>}
        {error && <p className="text-sm text-danger">{t("errors.generic")}</p>}
        <p className="text-xs text-fg-3">{t("coachTools.feed.privacy")}</p>
      </CardBody>
    </Card>
  );
}
