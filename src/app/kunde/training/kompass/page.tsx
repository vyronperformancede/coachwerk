import Link from "next/link";
import { Activity, Clock, Flag, Scale, StretchHorizontal } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { exerciseName } from "@/lib/exercise-name";
import { requireClient } from "@/server/auth";
import { isoDateInTz } from "@/server/training";
import { loadTrainingData } from "@/server/training-analytics";
import {
  balanceTargets, bestTrainingTime, LIMIT_AREAS, MUSCLES, muscleBalance, sorenessByExercise,
  type LimitArea, type Muscle, type SorenessLevels,
} from "@/lib/compass/training";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { LimitsCard, SorenessCard } from "./compass-cards";

export const generateMetadata = () => pageMetadata("trainingCompass");

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Trainings-Kompass (M5, M6, M8, Reha-Modus): Auswertungen aus den eigenen Sätzen, ohne KI. */
export default async function CompassPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const today = isoDateInTz(new Date());
  const supabase = await createClient();
  const [data, { data: logs }, { data: limits }] = await Promise.all([
    loadTrainingData(clientId, addDays(today, -180), today),
    supabase.from("soreness_logs").select("log_date, levels").eq("client_id", clientId).gte("log_date", addDays(today, -90)).order("log_date").limit(120),
    supabase.from("body_limits").select("areas, note").eq("client_id", clientId).maybeSingle(),
  ]);
  const from28 = addDays(today, -28);
  const recentSets = data.sets.filter((s) => s.startedAt.slice(0, 10) >= from28);
  const balance = muscleBalance(recentSets);
  const targets = balanceTargets(balance);
  const { data: pool } = targets.length
    ? await supabase.from("exercises").select("id, slug, name_de, name_en, name_tr, primary_muscle, difficulty")
      .is("organization_id", null).is("archived_at", null).in("primary_muscle", targets).lte("difficulty", 2).order("slug").limit(200)
    : { data: [] as { id: string; slug: string; name_de: string; name_en: string | null; name_tr: string | null; primary_muscle: string; difficulty: number }[] };
  const suggestions = targets.map((m) => ({ muscle: m, items: (pool ?? []).filter((x) => x.primary_muscle === m).slice(0, 3).map((x) => exerciseName(x, locale)) }));

  const sorenessLogs = (logs ?? []).map((l) => ({ date: l.log_date, levels: (l.levels ?? {}) as SorenessLevels }));
  const learned = sorenessByExercise(data.sets, sorenessLogs);
  const todayLevels = sorenessLogs.find((l) => l.date === today)?.levels ?? {};
  const time = bestTrainingTime(data.sessions, data.sets);
  const maxSets = Math.max(1, ...MUSCLES.map((m) => balance.sets[m]));
  const muscle = (m: Muscle) => t(`training.muscles.${m}` as MessageKey);
  const nf = (n: number, d = 0) => formatNumber(n, locale, d);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t("compass.title")} description={t("compass.lead")} />

      <Card data-testid="compass-balance">
        <CardHeader title={<span className="flex items-center gap-2"><Scale className="size-4 text-gold" aria-hidden />{t("compass.balance.title")}</span>} description={t("compass.balance.lead")} />
        <CardBody className="space-y-4">
          <ul className="grid gap-1.5 sm:grid-cols-2 sm:gap-x-6">
            {MUSCLES.map((m) => (
              <li key={m} className="flex items-center gap-2 text-sm">
                <span className="w-28 shrink-0 truncate text-fg-2">{muscle(m)}</span>
                <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full rounded-full bg-gold" style={{ width: `${(balance.sets[m] / maxSets) * 100}%` }} />
                </span>
                <span className="w-16 shrink-0 text-right text-xs tabular-nums text-fg-3">{t("compass.balance.sets", { n: balance.sets[m] })}</span>
              </li>
            ))}
          </ul>
          {balance.total < 20 ? (
            <p className="text-sm text-fg-2">{t("compass.balance.tooFew", { n: balance.total })}</p>
          ) : balance.findings.length ? (
            <ul className="space-y-2">
              {balance.findings.map((f, i) => (
                <li key={i} className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm" data-testid={`balance-${f.key}`}>
                  {f.key === "neglected" ? t("compass.balance.findings.neglected", { muscle: muscle(f.muscle) }) : t(`compass.balance.findings.${f.key}` as MessageKey, f.params)}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-success">{t("compass.balance.ok")}</p>}
          {suggestions.some((s) => s.items.length) && (
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold">{t("compass.balance.suggest")}</h3>
              <ul className="space-y-1 text-sm">
                {suggestions.filter((s) => s.items.length).map((s) => (
                  <li key={s.muscle}><span className="text-gold">{muscle(s.muscle)}:</span> {s.items.join(", ")}</li>
                ))}
              </ul>
            </div>
          )}
        </CardBody>
      </Card>

      <SorenessCard initial={todayLevels} learned={learned} />

      <Card data-testid="compass-time">
        <CardHeader title={<span className="flex items-center gap-2"><Clock className="size-4 text-gold" aria-hidden />{t("compass.time.title")}</span>} description={t("compass.time.lead")} />
        <CardBody className="space-y-3">
          <ul className="space-y-1.5">
            {time.slots.map((s) => (
              <li key={s.slot} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1"><span className="block text-fg-2">{t(`compass.time.slots.${s.slot}` as MessageKey)}</span>
                  <span className="block text-xs text-fg-3">{t("compass.time.sessions", { n: s.sessions })}</span></span>
                <span className={`w-16 shrink-0 text-right font-semibold tabular-nums ${time.best === s.slot ? "text-gold" : ""}`}>{s.sessions ? `${nf(s.index, 1)} %` : "–"}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm font-medium" data-testid="time-verdict">
            {time.best ? t("compass.time.best", { slot: t(`compass.time.bestSlot.${time.best}` as MessageKey), diff: nf(time.diff, 1) })
              : time.slots.filter((s) => s.sessions >= 3).length >= 2 ? t("compass.time.none") : t("compass.time.tooFew")}
          </p>
        </CardBody>
      </Card>

      <LimitsCard initial={{ areas: ((limits?.areas ?? []) as string[]).filter((a): a is LimitArea => (LIMIT_AREAS as readonly string[]).includes(a)), note: limits?.note ?? "" }} />

      <Card>
        <CardHeader title={<span className="flex items-center gap-2"><Activity className="size-4 text-gold" aria-hidden />{t("compass.tools.title")}</span>} />
        <CardBody className="grid gap-3 sm:grid-cols-2">
          <Link href="/kunde/training/mobility" className="rounded-lg border border-line p-3 transition hover:border-gold/60" data-testid="tool-mobility">
            <p className="flex items-center gap-2 font-medium"><StretchHorizontal className="size-4 text-gold" aria-hidden />{t("compass.tools.mobility")}</p>
            <p className="text-xs text-fg-3">{t("compass.tools.mobilityLead")}</p>
          </Link>
          <Link href="/kunde/training/rennen" className="rounded-lg border border-line p-3 transition hover:border-gold/60" data-testid="tool-race">
            <p className="flex items-center gap-2 font-medium"><Flag className="size-4 text-gold" aria-hidden />{t("compass.tools.race")}</p>
            <p className="text-xs text-fg-3">{t("compass.tools.raceLead")}</p>
          </Link>
        </CardBody>
      </Card>
    </div>
  );
}
