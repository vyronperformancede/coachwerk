import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { requestTime } from "@/lib/time";
import { isoDateInTz, weekdayIndex } from "@/lib/training-schedule";
import { fastingProgress, formatDuration, supplementAdherence } from "@/lib/nutrition/day-goals";
import { GOAL_COLS, loadFasts, loadSuggestions, loadSupplements } from "@/server/nutrition-goals";
import {
  decideClientTargetAction, deleteClientSupplementAction, refreshClientTargetAction, saveClientGoalsAction, saveClientSupplementAction,
} from "@/server/nutrition-goals-actions";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { parsePause } from "@/lib/nutrition/smart";
import { GoalsEditor } from "@/components/nutrition/goals-editor";
import { SupplementManager } from "@/components/nutrition/supplement-manager";
import { TargetSuggestionCard } from "@/components/nutrition/target-suggestion";
import { pageMetadata } from "@/lib/page-meta";
import { RefreshTarget } from "./refresh-target";
import { BankMinCoach } from "./bank-min-coach";
import type { BankMinUnit } from "@/lib/nutrition/smart";

export const generateMetadata = () => pageMetadata("nutritionTargets");

const STATUS_TONE = { pending: "warning", accepted: "success", dismissed: "neutral", no_change: "neutral", insufficient: "neutral" } as const;

/** Kundenakte: Trainings-/Ruhetag-Ziele, adaptives Kalorienziel, Fasten und Supplements. Sichtbarkeit über RLS (Kundenzugriff). */
export default async function ClientNutritionTargetsPage({ params }: PageProps<"/app/kunden/[id]/ernaehrungsziele">) {
  const { permissions } = await requireStaff();
  const { id } = await params;
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, first_name, last_name").eq("id", id).maybeSingle();
  if (!client) notFound();
  const canManage = permissions.has("nutrition.manage");
  const now = await requestTime();
  const today = isoDateInTz(new Date(now));
  const days = Array.from({ length: 7 }, (_, i) => isoDateInTz(new Date(now - (i + 1) * 86_400_000))).map((d) => ({ date: d, weekday: weekdayIndex(d) }));

  const [{ data: settings }, { data: assignment }, suggestions, fasts, items, { data: intakes }] = await Promise.all([
    supabase.from("client_nutrition_settings").select(`pause_from, pause_until, pause_mode, bank_min_unit, bank_min_value, bank_min_by_staff, ${GOAL_COLS}`).eq("client_id", id).maybeSingle(),
    supabase.from("nutrition_assignments").select("plan_id").eq("client_id", id).eq("status", "active").lte("start_date", today)
      .or(`end_date.is.null,end_date.gte.${today}`).limit(1).maybeSingle(),
    loadSuggestions(id, 8),
    loadFasts(id, 10),
    loadSupplements(id),
    supabase.from("supplement_intakes").select("item_id, intake_date").eq("client_id", id).gte("intake_date", days[6].date).lte("intake_date", days[0].date),
  ]);
  const name = `${client.first_name} ${client.last_name}`.trim();
  const pending = suggestions.find((s) => s.status === "pending");
  const adherence = supplementAdherence(items.filter((i) => i.active), intakes ?? [], days);

  return (
    <>
      <Link href={`/app/kunden/${id}`} className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {name}</Link>
      <PageHeader title={t("nutriGoals.coach.pageTitle")} description={t("nutriGoals.coach.subtitle", { name })} />
      {(() => {
        // Tracking-Pause, die der Kunde selbst geplant hat (N12)
        const p = parsePause(settings);
        return p && p.until >= today ? (
          <div className="mb-4" data-testid="coach-tracking-pause"><Alert tone="info">
            {t("smart.nutrition.pause.coach", { from: formatDate(p.from, locale), until: formatDate(p.until, locale), mode: t(`smart.nutrition.pause.modes.${p.mode}.title` as MessageKey) })}
          </Alert></div>
        ) : null;
      })()}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <section aria-labelledby="goals-h" className="space-y-2">
            <h2 id="goals-h" className="text-lg font-semibold">{t("nutriGoals.coach.goalsTitle")}</h2>
            {assignment && <p className="text-sm text-warning">{t("nutriGoals.coach.planActive")}</p>}
            <GoalsEditor
              action={saveClientGoalsAction}
              clientId={id}
              adaptive="edit"
              adaptiveHint={t("nutriGoals.adaptive.hintCoach")}
              readOnly={!canManage}
              note={[t("nutriGoals.coach.goalsHint"), settings && !settings.goals_set_by_staff && settings.kcal_goal ? t("nutriGoals.coach.lastSetByClient") : null, !canManage ? t("nutriGoals.coach.readOnly") : null].filter(Boolean).join(" ")}
              values={{
                kcal_goal: settings?.kcal_goal ?? null, protein_goal_g: settings?.protein_goal_g ?? null, carbs_goal_g: settings?.carbs_goal_g ?? null, fat_goal_g: settings?.fat_goal_g ?? null,
                rest_kcal_goal: settings?.rest_kcal_goal ?? null, rest_protein_goal_g: settings?.rest_protein_goal_g ?? null, rest_carbs_goal_g: settings?.rest_carbs_goal_g ?? null, rest_fat_goal_g: settings?.rest_fat_goal_g ?? null,
                training_weekdays: settings?.training_weekdays ?? [], adaptive_enabled: settings?.adaptive_enabled ?? false, weekly_rate_kg: Number(settings?.weekly_rate_kg ?? 0),
              }}
            />
          </section>
          <BankMinCoach clientId={id} goal={settings?.kcal_goal ?? null} canManage={canManage} locked={settings?.bank_min_by_staff ?? false}
            initial={{ unit: (settings?.bank_min_unit ?? "pct") as BankMinUnit, value: settings?.bank_min_value ?? null }} />
        </div>

        <div className="space-y-6">
          {pending && <TargetSuggestionCard coachView s={pending} canDecide={canManage} decide={decideClientTargetAction.bind(null, id)} />}
          <Card>
            <CardHeader title={t("nutriGoals.adaptive.history")} action={canManage && settings?.adaptive_enabled ? <RefreshTarget clientId={id} action={refreshClientTargetAction} /> : undefined} />
            <CardBody>
              {!suggestions.length ? <p className="text-sm text-fg-3">{t("nutriGoals.adaptive.historyEmpty")}</p> : (
                <ul className="divide-y divide-line text-sm" data-testid="suggestion-history">
                  {suggestions.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span>{t("nutriGoals.adaptive.week", { date: formatDate(s.week_start, locale) })}</span>
                      <span className="tabular-nums text-fg-2">
                        {s.status === "insufficient" && s.reason ? t(`nutriGoals.adaptive.insufficient.${s.reason}` as MessageKey).split(":")[0]
                          : s.suggested_kcal ? `${s.current_kcal} → ${s.applied_kcal ?? s.suggested_kcal} kcal` : ""}
                      </span>
                      <Badge tone={STATUS_TONE[s.status]}>{t(`nutriGoals.adaptive.status.${s.status}` as MessageKey)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("nutriGoals.fasting.coachTitle")} />
            <CardBody>
              {!fasts.length ? <p className="text-sm text-fg-3">{t("nutriGoals.fasting.coachEmpty")}</p> : (
                <ul className="divide-y divide-line text-sm" data-testid="coach-fasts">
                  {fasts.map((f) => {
                    const p = fastingProgress(f.started_at, f.target_hours, f.ended_at ? new Date(f.ended_at).getTime() : now);
                    return (
                      <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span>{formatDate(f.started_at, locale)}</span>
                        <span className="tabular-nums text-fg-2">
                          {f.ended_at ? t("nutriGoals.fasting.duration", { duration: formatDuration(p.elapsedMs, false), target: f.target_hours })
                            : t("nutriGoals.fasting.coachRunning", { time: formatDuration(p.elapsedMs, false), target: f.target_hours })}
                        </span>
                        {p.reached && <Badge tone="success">{t("nutriGoals.fasting.reached")}</Badge>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("nutriGoals.supplements.coachTitle")}
              action={<span className="text-sm text-fg-3" data-testid="supplement-adherence">{adherence.pct === null ? t("nutriGoals.supplements.adherenceNone") : t("nutriGoals.supplements.adherence", { pct: adherence.pct })}</span>} />
            <CardBody className="space-y-3">
              {canManage && <p className="text-sm text-fg-3">{t("nutriGoals.supplements.coachHint")}</p>}
              {canManage
                ? <SupplementManager staff items={items} clientId={id} save={saveClientSupplementAction} remove={deleteClientSupplementAction.bind(null, id)} />
                : (
                  <ul className="space-y-1 text-sm">
                    {items.map((i) => <li key={i.id}>{i.name}{i.dose ? ` · ${i.dose}` : ""} · {t(`nutriGoals.supplements.timings.${i.timing}` as MessageKey)}</li>)}
                  </ul>
                )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
