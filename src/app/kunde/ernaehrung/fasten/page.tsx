import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { loadFasts } from "@/server/nutrition-goals";
import { fastingStreak, formatDuration } from "@/lib/nutrition/day-goals";
import { FastingTimer } from "@/components/nutrition/fasting-timer";
import { Badge } from "@/components/ui/feedback";
import { DeleteFastButton } from "./delete-fast";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("fasting");

/** Fastentimer mit Protokoll-Auswahl, Startzeit-Korrektur und Verlauf. */
export default async function FastingPage() {
  const { clientId, membership } = await requireClient();
  if (membership.kind === "personal" && !(await loadOrgFeatures(membership.organizationId)).has("nutrition")) redirect("/kunde/abo?funktion=nutrition");
  const { t, locale } = await getT();
  const fasts = await loadFasts(clientId, 30);
  const active = fasts.find((f) => !f.ended_at) ?? null;
  const done = fasts.filter((f) => f.ended_at);
  const streak = fastingStreak(fasts);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/ernaehrung" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("diary.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("nutriGoals.fasting.pageTitle")}</h1>
        <p className="text-sm text-fg-3">{t("nutriGoals.fasting.subtitle")}</p>
      </div>
      <FastingTimer active={active} last={done[0] ?? null} defaultHours={(active ?? done[0])?.target_hours ?? 16} />
      {streak > 1 && <p className="text-sm text-gold" data-testid="fasting-streak">{t("nutriGoals.fasting.streak", { count: streak })}</p>}
      <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="fast-history">
        <h2 id="fast-history" className="mb-2 font-semibold">{t("nutriGoals.fasting.history")}</h2>
        {!done.length ? <p className="text-sm text-fg-3">{t("nutriGoals.fasting.historyEmpty")}</p> : (
          <ul className="divide-y divide-line">
            {done.map((f) => {
              const ms = new Date(f.ended_at!).getTime() - new Date(f.started_at).getTime();
              const reached = ms >= f.target_hours * 3_600_000;
              return (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span>{formatDate(f.started_at, locale)}</span>
                  <span className="tabular-nums text-fg-2">{t("nutriGoals.fasting.duration", { duration: formatDuration(ms, false), target: f.target_hours })}</span>
                  <span className="flex items-center gap-2">
                    {reached && <Badge tone="success">{t("nutriGoals.fasting.reached")}</Badge>}
                    <DeleteFastButton id={f.id} />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <p className="text-xs text-fg-3">{t("nutriGoals.fasting.disclaimer")}</p>
    </div>
  );
}
