import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDate, formatDateTime, formatNumber } from "@/i18n/format";
import { contentLocale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { loadClientReport } from "@/server/reporting";
import { loadTodayPlan } from "@/server/training";
import { aggregate, movingAverage, type Point } from "@/lib/progress/series";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { ProgressLineChart } from "@/components/progress/line-chart";
import { NoteForm } from "@/app/app/kunden/[id]/note-form";

const BODY_METRICS = ["body_fat", "chest", "waist", "hip", "arm", "thigh", "calf"] as const;

function shift(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Check-in-Cockpit: alle für die Bearbeitung relevanten Kundendaten auf einer Seite.
 * Vergleichszeitraum: seit dem vorherigen eingereichten Check-in (max. 28 Tage), sonst die letzten 7 Tage.
 * Alle Daten werden mit den Rechten der angemeldeten Person geladen (RLS); Abschnitte ohne Recht bleiben leer.
 */
export async function CheckinCockpit({ clientId, dueDate, previousDue, today, canNotesInternal, permissions }: {
  clientId: string; dueDate: string; previousDue: string | null; today: string; canNotesInternal: boolean; permissions: Set<string>;
}) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const to = dueDate > today ? today : dueDate;
  const fromCandidate = previousDue ? shift(previousDue, 1) : shift(to, -6);
  const from = fromCandidate > to ? shift(to, -6) : fromCandidate < shift(to, -27) ? shift(to, -27) : fromCandidate;

  const [report, { data: weights }, { data: body }, { data: photos }, { data: tasks }, { data: notes }, { data: conv }, plan, { data: nutrition }, { data: sleep }] = await Promise.all([
    permissions.has("progress.view") ? loadClientReport(clientId, from, to) : Promise.resolve(null),
    supabase.from("body_measurements").select("measured_on, value").eq("client_id", clientId).eq("metric_key", "weight").gte("measured_on", shift(today, -180)).order("measured_on"),
    supabase.from("body_measurements").select("metric_key, measured_on, value").eq("client_id", clientId).in("metric_key", [...BODY_METRICS]).order("measured_on", { ascending: false }).limit(200),
    supabase.from("progress_photos").select("id, file_id, view, taken_on").eq("client_id", clientId).order("taken_on", { ascending: false }).limit(6),
    supabase.from("tasks").select("id, title, due_at, audience, status").eq("client_id", clientId).in("status", ["open", "in_progress"]).order("due_at", { nullsFirst: false }).limit(8),
    supabase.from("client_notes").select("id, body, visibility, created_at").eq("client_id", clientId).order("created_at", { ascending: false }).limit(3),
    supabase.from("conversations").select("id").eq("client_id", clientId).eq("kind", "direct").maybeSingle(),
    loadTodayPlan(clientId, today),
    supabase.from("nutrition_assignments").select("plan_id, nutrition_plans(name)").eq("client_id", clientId).eq("status", "active").limit(1).maybeSingle(),
    supabase.from("body_measurements").select("value").eq("client_id", clientId).eq("metric_key", "sleep_hours").gte("measured_on", from).lte("measured_on", to),
  ]);
  const { data: messages } = conv
    ? await supabase.from("messages").select("id, sender_id, kind, body, created_at, deleted_at").eq("conversation_id", conv.id).order("created_at", { ascending: false }).limit(5)
    : { data: [] as { id: string; sender_id: string | null; kind: string; body: string | null; created_at: string; deleted_at: string | null }[] };
  const { data: clientUser } = await supabase.from("clients").select("user_id").eq("id", clientId).maybeSingle();

  const weightPts: Point[] = aggregate((weights ?? []).map((w) => ({ date: w.measured_on, value: Number(w.value) })), "day", "avg");
  const latestBody = new Map<string, { cur: number; curDate: string; prev?: number }>();
  for (const b of body ?? []) {
    const e = latestBody.get(b.metric_key);
    if (!e) latestBody.set(b.metric_key, { cur: Number(b.value), curDate: b.measured_on });
    else if (e.prev === undefined && b.measured_on !== e.curDate) e.prev = Number(b.value);
  }
  const sleepAvg = sleep?.length ? sleep.reduce((a, s) => a + Number(s.value), 0) / sleep.length : null;
  const n = (v: number | null | undefined, d = 0) => (v == null ? "–" : formatNumber(v, locale, d));
  const habitsLogged = report?.habits.reduce((a, h) => a + h.logged, 0) ?? 0;
  const habitsExpected = report?.habits.reduce((a, h) => a + h.expected, 0) ?? 0;

  return (
    <div className="space-y-6" data-testid="checkin-cockpit">
      <p className="text-sm text-fg-2">{t("cockpit.window", { from: formatDate(from, locale), to: formatDate(to, locale) })}</p>
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        <Card>
          <CardHeader title={t("cockpit.weight")} action={<Link href={`/app/kunden/${clientId}/fortschritt?metric=weight`} className="text-sm text-gold hover:underline">{t("cockpit.more")}</Link>} />
          <CardBody>
            <ProgressLineChart points={weightPts} average={movingAverage(weightPts)} unit="kg" locale={locale} decimals={1}
              labels={{ values: t("progress.values"), average: t("progress.average"), goal: t("progress.goal"), empty: t("progress.empty"), chart: t("cockpit.weight") }} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("cockpit.measurements")} />
          <CardBody>
            {!latestBody.size ? <p className="text-sm text-fg-3">{t("cockpit.none")}</p> : (
              <dl className="divide-y divide-line text-sm">
                {BODY_METRICS.filter((m) => latestBody.has(m)).map((m) => {
                  const e = latestBody.get(m)!;
                  const d = e.prev !== undefined ? e.cur - e.prev : null;
                  return (
                    <div key={m} className="flex justify-between gap-2 py-1.5">
                      <dt className="text-fg-2">{t(`progress.metrics.${m}` as MessageKey)}</dt>
                      <dd className="tabular-nums">{n(e.cur, 1)} {m === "body_fat" ? "%" : "cm"}{d != null && <span className="ml-2 text-xs text-fg-3">{d >= 0 ? "+" : "−"}{n(Math.abs(d), 1)}</span>}</dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("cockpit.photos")} action={<Link href={`/app/kunden/${clientId}/fortschritt`} className="text-sm text-gold hover:underline">{t("cockpit.compare")}</Link>} />
          <CardBody>
            {!photos?.length ? <p className="text-sm text-fg-3">{t("cockpit.none")}</p> : (
              <ul className="grid grid-cols-3 gap-2">
                {photos.map((p) => (
                  <li key={p.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- private Datei über Signed-URL-Weiterleitung */}
                    <img src={`/api/files/${p.file_id}`} alt={t("cockpit.photoAlt", { view: t(`progress.views.${p.view}` as MessageKey), date: formatDate(p.taken_on, locale) })} className="aspect-[3/4] w-full rounded object-cover" loading="lazy" />
                    <p className="mt-1 text-xs text-fg-3">{formatDate(p.taken_on, locale)}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("cockpit.training")} action={<Link href={`/app/kunden/${clientId}/training-analyse`} className="text-sm text-gold hover:underline">{t("cockpit.more")}</Link>} />
          <CardBody>
            {!report ? <p className="text-sm text-fg-3">{t("cockpit.noAccess")}</p> : (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-fg-3">{t("trainingStats.sessions")}</dt><dd className="text-lg font-semibold tabular-nums">{report.training.sessions}</dd></div>
                <div><dt className="text-fg-3">{t("trainingStats.volume")}</dt><dd className="text-lg font-semibold tabular-nums">{n(report.training.volumeKg)} kg</dd></div>
                <div><dt className="text-fg-3">{t("trainingStats.sets")}</dt><dd className="tabular-nums">{report.training.sets}</dd></div>
                <div><dt className="text-fg-3">{t("trainingStats.avgRpe")}</dt><dd className="tabular-nums">{n(report.training.avgRpe, 1)}</dd></div>
                {!!report.training.records.length && (
                  <div className="col-span-2"><dt className="text-fg-3">{t("cockpit.newRecords")}</dt>
                    <dd>{report.training.records.slice(0, 3).map((r) => `${contentLocale(locale) === "en" && r.nameEn ? r.nameEn : r.name} (${n(r.value, 1)} kg)`).join(", ")}</dd></div>
                )}
              </dl>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("cockpit.nutrition")} />
          <CardBody>
            {!report ? <p className="text-sm text-fg-3">{t("cockpit.noAccess")}</p> : (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-fg-3">{t("cockpit.daysLogged")}</dt><dd className="text-lg font-semibold tabular-nums">{report.nutrition.daysLogged}</dd></div>
                <div><dt className="text-fg-3">{t("cockpit.waterDays")}</dt><dd className="tabular-nums">{report.nutrition.waterDays}</dd></div>
                <div><dt className="text-fg-3">{t("cockpit.avgKcal")}</dt><dd className="tabular-nums">{n(report.nutrition.avgKcal)}</dd></div>
                <div><dt className="text-fg-3">{t("cockpit.avgProtein")}</dt><dd className="tabular-nums">{report.nutrition.avgProteinG != null ? `${n(report.nutrition.avgProteinG)} g` : "–"}</dd></div>
              </dl>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("cockpit.recovery")} />
          <CardBody>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-fg-3">{t("cockpit.sleep")}</dt><dd className="text-lg font-semibold tabular-nums">{sleepAvg != null ? `${n(sleepAvg, 1)} h` : "–"}</dd></div>
              <div><dt className="text-fg-3">{t("cockpit.activities")}</dt><dd className="tabular-nums">{report ? t("cockpit.activityValue", { count: report.activities.count, minutes: report.activities.minutes }) : "–"}</dd></div>
              <div className="col-span-2"><dt className="text-fg-3">{t("cockpit.habits")}</dt>
                <dd>{!report?.habits.length ? "–" : (
                  <ul className="mt-1 space-y-1">{report.habits.slice(0, 5).map((h) => (
                    <li key={h.title} className="flex justify-between gap-2"><span>{h.title}</span><span className="tabular-nums text-fg-2">{h.logged}/{h.expected}</span></li>
                  ))}</ul>
                )}{habitsExpected > 0 && <p className="mt-1 text-xs text-fg-3">{t("cockpit.habitTotal", { logged: habitsLogged, expected: habitsExpected })}</p>}</dd></div>
            </dl>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title={t("cockpit.plans")} />
          <CardBody className="space-y-2 text-sm">
            {permissions.has("training.manage") && (plan.assignment ? (
              <Link href={`/app/training/${plan.assignment.program_id}`} className="flex justify-between gap-2 rounded-lg border border-line p-3 hover:border-gold">
                <span>{t("cockpit.editTraining")}</span><span className="text-fg-2">{(plan.assignment.workout_programs as { name: string } | null)?.name}</span>
              </Link>
            ) : <p className="text-fg-3">{t("cockpit.noTrainingPlan")}</p>)}
            {permissions.has("nutrition.manage") && (nutrition ? (
              <Link href={`/app/ernaehrung/${nutrition.plan_id}`} className="flex justify-between gap-2 rounded-lg border border-line p-3 hover:border-gold">
                <span>{t("cockpit.editNutrition")}</span><span className="text-fg-2">{(nutrition.nutrition_plans as { name: string } | null)?.name}</span>
              </Link>
            ) : <p className="text-fg-3">{t("cockpit.noNutritionPlan")}</p>)}
            <p className="text-xs text-fg-3">{t("cockpit.planHint")}</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("cockpit.openTasks")} />
          <CardBody>
            {!tasks?.length ? <p className="text-sm text-fg-3">{t("cockpit.none")}</p> : (
              <ul className="space-y-1 text-sm">{tasks.map((tk) => (
                <li key={tk.id} className="flex justify-between gap-2"><span>{tk.title}</span>
                  <span className="flex gap-1">{tk.due_at && <span className="text-xs text-fg-3">{formatDate(tk.due_at, locale)}</span>}<Badge>{t(tk.audience === "client" ? "cockpit.forClient" : "cockpit.forTeam")}</Badge></span></li>
              ))}</ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("cockpit.messages")} action={conv && permissions.has("messages.use") ? <Link href={`/app/nachrichten/${conv.id}`} className="text-sm text-gold hover:underline">{t("cockpit.openChat")}</Link> : undefined} />
          <CardBody>
            {!messages?.length ? <p className="text-sm text-fg-3">{t("cockpit.none")}</p> : (
              <ul className="space-y-2 text-sm">{[...messages].reverse().map((m) => (
                <li key={m.id} className={m.sender_id && m.sender_id === clientUser?.user_id ? "" : "text-right"}>
                  <p className="inline-block max-w-full rounded-lg bg-surface-2 px-3 py-1.5 text-left">
                    {m.deleted_at ? <em className="text-fg-3">{t("cockpit.deleted")}</em> : m.kind === "text" ? (m.body ?? "").slice(0, 200) : <em className="text-fg-3">{t("cockpit.attachment")}</em>}
                  </p>
                  <p className="text-xs text-fg-3">{formatDateTime(m.created_at, locale)}</p>
                </li>
              ))}</ul>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("cockpit.notes")} action={<Link href={`/app/kunden/${clientId}`} className="text-sm text-gold hover:underline">{t("cockpit.clientFile")}</Link>} />
        <CardBody className="space-y-3">
          {!!notes?.length && (
            <ul className="space-y-2 text-sm">{notes.map((no) => (
              <li key={no.id} className="rounded-lg border border-line p-2">
                <div className="mb-1 flex justify-between gap-2 text-xs text-fg-3"><span>{formatDateTime(no.created_at, locale)}</span>
                  <Badge tone={no.visibility === "internal" ? "warning" : "neutral"}>{t(no.visibility === "internal" ? "clients.internalNote" : "clients.sharedNote")}</Badge></div>
                <p className="whitespace-pre-wrap">{no.body}</p>
              </li>
            ))}</ul>
          )}
          {permissions.has("clients.manage") && <NoteForm clientId={clientId} canInternal={canNotesInternal} />}
        </CardBody>
      </Card>
    </div>
  );
}
