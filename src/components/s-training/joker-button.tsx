"use client";

import { useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { applyStreakJokerAction } from "@/server/s-training-actions";

/** Serien-Joker: verpassten Tag überbrücken (max. 2 pro Monat). */
export function JokerButton({ habitId, date, left }: { habitId: string; date: string; left: number }) {
  const { t, locale } = useT();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<MessageKey | null>(null);
  if (left <= 0) return <p className="text-xs text-fg-3">{t("sTraining.joker.limit")}</p>;
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="joker">
      <Button type="button" size="sm" variant="secondary" disabled={pending}
        onClick={() => start(async () => { const r = await applyStreakJokerAction({ habitId, date }); setMsg(r.ok ? "sTraining.joker.used" : (r.error as MessageKey)); })}>
        <Sparkles className="size-4" aria-hidden />{t("sTraining.joker.use", { date: formatDate(date, locale) })}
      </Button>
      <span className="text-xs text-fg-3">{msg ? t(msg) : t("sTraining.joker.left", { n: left })}</span>
    </div>
  );
}
