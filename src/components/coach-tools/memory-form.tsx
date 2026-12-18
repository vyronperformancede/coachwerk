"use client";
import { useState, useTransition } from "react";
import { CalendarClock, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { formatDate } from "@/i18n/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { addMemoryAction, deleteMemoryAction } from "@/server/coach-tools-actions";

export interface MemoryRow { id: string; body: string; remind_on: string | null }

export function daysUntil(date: string, today: string) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export function MemoryList({ rows, today, compact = false }: { rows: MemoryRow[]; today: string; compact?: boolean }) {
  const { t, locale } = useT();
  const [, start] = useTransition();
  if (rows.length === 0) return compact ? null : <p className="text-sm text-fg-3">{t("coachTools.memory.empty")}</p>;
  return (
    <ul className="space-y-1.5 text-sm">
      {rows.map((m) => {
        const d = m.remind_on ? daysUntil(m.remind_on, today) : null;
        const soon = d != null && d >= 0 && d <= 7;
        return (
          <li key={m.id} className="flex items-start gap-2">
            <span className="min-w-0 flex-1">
              {m.body}
              {m.remind_on && (
                <span className={soon ? "ml-2 inline-flex items-center gap-1 text-xs text-gold" : "ml-2 inline-flex items-center gap-1 text-xs text-fg-3"}>
                  <CalendarClock className="size-3" aria-hidden />
                  {formatDate(m.remind_on, locale)}
                  {soon && ` · ${d === 0 ? t("coachTools.memory.dueToday") : d === 1 ? t("coachTools.memory.dueTomorrow") : t("coachTools.memory.dueIn", { n: d! })}`}
                </span>
              )}
            </span>
            {!compact && (
              <button type="button" className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-fg-3 hover:text-danger" aria-label={t("coachTools.memory.delete")}
                onClick={() => start(async () => { await deleteMemoryAction(m.id); })}><X className="size-4" aria-hidden /></button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function MemoryForm({ clientId }: { clientId: string }) {
  const { t } = useT();
  const [body, setBody] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const r = await addMemoryAction({ clientId, body, remindOn: date });
        if (r.ok) { setBody(""); setDate(""); setError(null); } else setError(t(r.error as MessageKey));
      });
    }}>
      <Input value={body} onChange={(e) => setBody(e.target.value)} maxLength={200} placeholder={t("coachTools.memory.placeholder")} aria-label={t("coachTools.memory.placeholder")} className="min-w-48 flex-1" data-testid="memory-input" />
      <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={t("coachTools.memory.remindOn")} className="w-40" />
      <Button type="submit" size="sm" loading={busy} disabled={body.trim().length < 2}>{t("coachTools.memory.add")}</Button>
      {error && <p role="alert" className="basis-full text-sm text-danger">{error}</p>}
    </form>
  );
}
