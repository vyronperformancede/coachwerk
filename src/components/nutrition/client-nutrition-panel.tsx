import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requestTime } from "@/lib/time";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { endNutritionAssignmentAction } from "@/app/app/ernaehrung/actions";
import { AssignNutritionForm, NutritionFeedbackForm } from "./client-nutrition-forms";

/** Ernährungsbereich auf der Kunden-Detailseite. */
export async function ClientNutritionPanel({ clientId, canManage }: { clientId: string; canManage: boolean }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const now = await requestTime();
  const since = new Date(now - 6 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: assignments }, { data: plans }, { data: logs }, { data: water }, { data: settings }, { data: feedback }, { data: photos }, { count: pendingTargets }] = await Promise.all([
    supabase.from("nutrition_assignments").select("id, status, start_date, end_date, nutrition_plans(id, name)").eq("client_id", clientId).in("status", ["scheduled", "active"]),
    canManage
      ? supabase.from("nutrition_plans").select("id, name, is_template").is("archived_at", null).or(`client_id.is.null,client_id.eq.${clientId}`).order("is_template", { ascending: false }).order("name").limit(200)
      : Promise.resolve({ data: [] as { id: string; name: string; is_template: boolean }[] }),
    supabase.from("nutrition_logs").select("log_date, kcal, protein_g, carbs_g, fat_g").eq("client_id", clientId).gte("log_date", since),
    supabase.from("water_logs").select("log_date, ml").eq("client_id", clientId).gte("log_date", since),
    supabase.from("client_nutrition_settings").select("preferences, allergies").eq("client_id", clientId).maybeSingle(),
    supabase.from("nutrition_feedback").select("id, log_date, body").eq("client_id", clientId).order("created_at", { ascending: false }).limit(3),
    supabase.from("meal_photos").select("id, file_id, log_date, slot, coach_commented_at").eq("client_id", clientId).gte("log_date", since)
      .order("log_date", { ascending: false }).order("created_at", { ascending: false }).limit(30),
    supabase.from("nutrition_target_suggestions").select("id", { count: "exact", head: true }).eq("client_id", clientId).eq("status", "pending"),
  ]);
  const openPhotos = (photos ?? []).filter((p) => !p.coach_commented_at).length;
  const byDay = new Map<string, { kcal: number; p: number; c: number; f: number; n: number; incomplete: boolean }>();
  for (const l of logs ?? []) {
    const d = byDay.get(l.log_date) ?? { kcal: 0, p: 0, c: 0, f: 0, n: 0, incomplete: false };
    d.kcal += Number(l.kcal ?? 0); d.p += Number(l.protein_g ?? 0); d.c += Number(l.carbs_g ?? 0); d.f += Number(l.fat_g ?? 0); d.n += 1;
    if (l.kcal === null) d.incomplete = true;
    byDay.set(l.log_date, d);
  }
  const days = Array.from({ length: 7 }, (_, i) => new Date(now - i * 86_400_000).toISOString().slice(0, 10));
  const today = new Date(now).toISOString().slice(0, 10);

  return (
    <Card>
      <CardHeader title={t("nutrition.assign.title")} />
      <CardBody className="space-y-5">
        {!assignments?.length ? <p className="text-sm text-fg-3">{t("nutrition.assign.none")}</p> : (
          <ul className="space-y-2">
            {assignments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3">
                <div>
                  <Link href={`/app/ernaehrung/${a.nutrition_plans?.id}`} className="font-medium hover:text-gold">{a.nutrition_plans?.name}</Link>
                  <p className="text-xs text-fg-3">{formatDate(a.start_date, locale)}{a.end_date ? ` – ${formatDate(a.end_date, locale)}` : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={a.status === "active" ? "success" : "neutral"}>{t(`training.assign.status.${a.status}` as MessageKey)}</Badge>
                  {canManage && (
                    <form action={endNutritionAssignmentAction}>
                      <input type="hidden" name="id" value={a.id} /><input type="hidden" name="clientId" value={clientId} />
                      <Button type="submit" size="sm" variant="ghost">{t("training.assign.end")}</Button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {canManage && !!plans?.length && <AssignNutritionForm clientId={clientId} plans={plans} defaultDate={today} />}

        <div className="flex flex-wrap items-center gap-2" data-testid="panel-nutrition-targets">
          <Link href={`/app/kunden/${clientId}/ernaehrungsziele`} className="text-sm text-gold underline-offset-2 hover:underline">{t("nutriGoals.coach.panelLink")}</Link>
          {!!pendingTargets && <Badge tone="warning">{t("nutriGoals.coach.panelPending")}</Badge>}
        </div>

        {(settings?.preferences || settings?.allergies) && (
          <dl className="space-y-1 text-sm">
            {settings.preferences && <div><dt className="text-xs text-fg-3">{t("diary.preferences")}</dt><dd>{settings.preferences}</dd></div>}
            {settings.allergies && <div><dt className="text-xs text-fg-3">{t("diary.allergies")}</dt><dd>{settings.allergies}</dd></div>}
          </dl>
        )}

        <div>
          <h3 className="mb-2 text-sm font-medium">{t("nutrition.assign.recentDays")}</h3>
          <table className="w-full text-sm tabular-nums">
            <tbody className="divide-y divide-line">
              {days.map((d) => {
                const v = byDay.get(d);
                const w = water?.find((x) => x.log_date === d)?.ml;
                return (
                  <tr key={d}>
                    <td className="py-1.5 text-fg-2">{formatDate(d, locale)}</td>
                    <td className="py-1.5 text-right">{v ? `${Math.round(v.kcal)}${v.incomplete ? "*" : ""} kcal` : "–"}</td>
                    <td className="py-1.5 text-right text-fg-3">{v ? `${t("nutrition.abbr.protein")} ${Math.round(v.p)} · ${t("nutrition.abbr.carbs")} ${Math.round(v.c)} · ${t("nutrition.abbr.fat")} ${Math.round(v.f)}` : ""}</td>
                    <td className="py-1.5 text-right text-fg-3">{w ? `${w} ml` : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!!photos?.length && (
          <div data-testid="panel-meal-photos">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">{t("mealPhotos.coachTitle")}</h3>
              <div className="flex items-center gap-2">
                {openPhotos > 0 && <Badge tone="warning">{t("mealPhotos.uncommented", { count: openPhotos })}</Badge>}
                <Link href={`/app/kunden/${clientId}/mahlzeitenfotos`} className="text-sm text-gold underline-offset-2 hover:underline">{t("mealPhotos.showAll")}</Link>
              </div>
            </div>
            <ul className="flex flex-wrap gap-2">
              {photos.slice(0, 8).map((p) => (
                <li key={p.id}>
                  <Link href={`/app/kunden/${clientId}/mahlzeitenfotos#mp-day-${p.log_date}`} className="relative block size-16 overflow-hidden rounded-lg border border-line hover:border-gold">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/files/${p.file_id}`} alt={t("mealPhotos.photoAlt", { slot: t(`nutrition.slots.${p.slot}` as MessageKey), date: formatDate(p.log_date, locale) })} loading="lazy" className="size-full object-cover" />
                    {!p.coach_commented_at && <span className="absolute right-1 top-1 size-2.5 rounded-full bg-gold ring-2 ring-surface" aria-hidden />}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!!feedback?.length && (
          <ul className="space-y-1 text-sm">
            {feedback.map((f) => <li key={f.id}><span className="text-xs text-fg-3">{formatDate(f.log_date, locale)}:</span> {f.body}</li>)}
          </ul>
        )}
        {canManage && <NutritionFeedbackForm clientId={clientId} defaultDate={today} />}
      </CardBody>
    </Card>
  );
}
