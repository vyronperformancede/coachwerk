import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { requireClient } from "@/server/auth";
import { isoDateInTz, loadTodayPlan } from "@/server/training";
import { prescription } from "@/lib/workout/prescription";
import { PageHeader, EmptyState } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { pageMetadata } from "@/lib/page-meta";
import { brand } from "@/config/brand";
import { createClient } from "@/lib/supabase/server";
import { formatNumber } from "@/i18n/format";
import type { getT as GetT } from "@/i18n/server";
import type { Locale } from "@/i18n/config";
import { GymCard } from "./gym-card";

type T = Awaited<ReturnType<typeof GetT>>["t"];

/** Letzte abgeschlossene Trainings (je Titel das neueste) als Karten-Vorlage: Arbeitssätze × übliche Wiederholungen · Gewicht. */
async function loadRecentWorkouts(clientId: string, t: T, locale: Locale) {
  const supabase = await createClient();
  const { data: sessions } = await supabase.from("workout_sessions").select("id, title").eq("client_id", clientId).eq("status", "completed")
    .order("started_at", { ascending: false }).limit(30);
  const seen = new Set<string>();
  const pick = (sessions ?? []).filter((s) => !seen.has(s.title) && seen.add(s.title)).slice(0, 6);
  if (!pick.length) return [];
  const { data: sets } = await supabase.from("workout_sets").select("session_id, exercise_name, exercise_order, set_type, weight_kg, reps")
    .in("session_id", pick.map((s) => s.id)).eq("completed", true).neq("set_type", "warmup").order("exercise_order").limit(1000);
  return pick.map((s) => {
    const byEx = new Map<string, { n: number; reps: number[]; kg: number[] }>();
    for (const x of (sets ?? []).filter((y) => y.session_id === s.id)) {
      const e = byEx.get(x.exercise_name) ?? { n: 0, reps: [], kg: [] };
      e.n++;
      if (x.reps != null) e.reps.push(x.reps);
      if (x.weight_kg != null) e.kg.push(Number(x.weight_kg));
      byEx.set(x.exercise_name, e);
    }
    const items = [...byEx.entries()].map(([name, e]) => {
      const reps = e.reps.length ? Math.max(...e.reps) : null;
      const kg = e.kg.length ? Math.max(...e.kg) : null;
      return { name, group: "", rest: "", line: [reps != null ? `${e.n} × ${reps}` : t("gymTools.card.setsOnly", { n: e.n }), kg ? `${formatNumber(kg, locale, 1)} kg` : ""].filter(Boolean).join(" · ") };
    });
    return { id: s.id, title: s.title, items };
  }).filter((r) => r.items.length > 0);
}

export const generateMetadata = () => pageMetadata("gymCard");

/** Gym-Karte: Trainingstag als kleine Karte zum Drucken oder als Sperrbildschirm-Bild. */
export default async function GymCardPage({ searchParams }: { searchParams: Promise<{ tag?: string; einheit?: string }> }) {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const today = isoDateInTz(new Date());
  const { plan, todayIdx, assignment } = await loadTodayPlan(clientId, today);
  const days = (plan?.days ?? []).filter((d) => !d.is_rest && d.exercises.length > 0).sort((a, b) => a.day_index - b.day_index);
  const wanted = Number(sp.tag);
  const day = days.find((d) => d.day_index === wanted) ?? days.find((d) => d.day_index >= todayIdx) ?? days[0];
  // Ohne Plan (z. B. Selbst-Tracker): Karte aus den letzten eigenen Trainings
  const recent = day ? [] : await loadRecentWorkouts(clientId, t, locale);
  const picked = recent.find((r) => r.id === sp.einheit) ?? recent[0];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="print:hidden"><PageHeader title={t("gymTools.card.title")} description={t("gymTools.card.lead")} /></div>
      {!day && picked && (
        <>
          {recent.length > 1 && (
            <nav aria-label={t("gymTools.card.day")} className="flex flex-wrap gap-2 print:hidden">
              {recent.map((r) => (
                <Link key={r.id} href={`/kunde/training/karte?einheit=${r.id}`} aria-current={r.id === picked.id ? "page" : undefined}
                  className={cn("rounded-full border px-3 py-1 text-sm", r.id === picked.id ? "border-gold bg-gold/15 text-gold" : "border-line text-fg-2 hover:border-gold/60")}>
                  {r.title}
                </Link>
              ))}
            </nav>
          )}
          <GymCard program={t("gymTools.card.fromWorkout")} title={picked.title} items={picked.items} footer={t("gymTools.card.footer", { product: brand.shortName })} />
        </>
      )}
      {!day && !picked ? <EmptyState title={t("gymTools.card.noPlan")} /> : !day ? null : (
        <>
          {days.length > 1 && (
            <nav aria-label={t("gymTools.card.day")} className="flex flex-wrap gap-2 print:hidden">
              {days.map((d) => (
                <Link key={d.key} href={`/kunde/training/karte?tag=${d.day_index}`} aria-current={d.key === day.key ? "page" : undefined}
                  className={cn("rounded-full border px-3 py-1 text-sm", d.key === day.key ? "border-gold bg-gold/15 text-gold" : "border-line text-fg-2 hover:border-gold/60")}>
                  {t(`training.weekdaysShort.${d.day_index}` as MessageKey)} · {d.name || t(`training.weekdays.${d.day_index}` as MessageKey)}
                </Link>
              ))}
            </nav>
          )}
          <GymCard
            program={(assignment?.workout_programs as { name?: string } | null)?.name ?? ""}
            title={`${t(`training.weekdays.${day.day_index}` as MessageKey)}${day.name ? ` · ${day.name}` : ""}`}
            items={day.exercises.map((e) => ({
              name: e.name,
              line: prescription({ ...e, tempo: e.tempo ?? "", rest_seconds: null }, t),
              rest: e.rest_seconds ? t("gymTools.card.rest", { s: e.rest_seconds }) : "",
              group: e.group_key,
            }))}
            footer={t("gymTools.card.footer", { product: brand.shortName })}
          />
        </>
      )}
    </div>
  );
}
