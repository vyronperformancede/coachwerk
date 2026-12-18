import { MessageCircleQuestion } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { QuestionAnswerItem } from "./question-answer";

/** M12: Fragen-Kiste in der Kundenakte, als Agenda mit passenden Daten (nur wenn der Kunde die App nutzt). */
export async function ClientQuestionsPanel({ clientId, today }: { clientId: string; today: string }) {
  const supabase = await createClient();
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - 14 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: qs }, { count: workouts }, { data: weights }, { data: checkin }, { data: food }] = await Promise.all([
    supabase.from("client_questions").select("id, body, topic, status, answer, created_at").eq("client_id", clientId)
      .order("status").order("created_at", { ascending: false }).limit(30),
    supabase.from("workout_sessions").select("id", { count: "exact", head: true }).eq("client_id", clientId).eq("status", "completed").gte("finished_at", from),
    supabase.from("body_measurements").select("value, measured_on").eq("client_id", clientId).eq("metric_key", "weight").gte("measured_on", from).order("measured_on"),
    supabase.from("checkins").select("submitted_at").eq("client_id", clientId).not("submitted_at", "is", null).order("submitted_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("nutrition_logs").select("log_date, kcal").eq("client_id", clientId).gte("log_date", from).limit(2000),
  ]);
  const open = (qs ?? []).filter((q) => q.status === "open");
  const answered = (qs ?? []).length - open.length;
  if (!qs?.length) return null;
  const { t, locale } = await getT();
  const k = "coachTools.questions";
  const days = new Map<string, number>();
  for (const f of food ?? []) days.set(f.log_date, (days.get(f.log_date) ?? 0) + Number(f.kcal ?? 0));
  const avgKcal = days.size ? Math.round([...days.values()].reduce((a, b) => a + b, 0) / days.size) : null;
  const w = weights ?? [];
  return (
    <Card id="fragen" data-testid="coach-questions">
      <CardHeader title={<span className="flex items-center gap-2"><MessageCircleQuestion className="size-4 text-gold" aria-hidden />{t(`${k}.coachTitle`)}</span>}
        description={t(`${k}.coachLead`)} />
      <CardBody className="space-y-4">
        {open.length === 0 ? <p className="text-sm text-fg-3">{t(`${k}.none`)}</p> : (
          <ol className="space-y-3">
            {open.map((q, i) => <QuestionAnswerItem key={q.id} n={i + 1} id={q.id} body={q.body} topic={t(`${k}.topics.${q.topic}` as MessageKey)} date={formatDate(q.created_at, locale)} />)}
          </ol>
        )}
        <div className="rounded-lg border border-line p-3 text-sm">
          <p className="mb-1 text-xs font-medium text-fg-3">{t(`${k}.dataTitle`)}</p>
          <ul className="space-y-0.5 text-fg-2">
            <li>{t(`${k}.data.workouts`, { n: workouts ?? 0 })}</li>
            {w.length >= 2 && <li>{t(`${k}.data.weight`, { from: formatNumber(Number(w[0].value), locale, 1), to: formatNumber(Number(w.at(-1)!.value), locale, 1) })}</li>}
            {avgKcal != null && <li>{t(`${k}.data.kcal`, { kcal: formatNumber(avgKcal, locale), days: days.size })}</li>}
            <li>{checkin?.submitted_at ? t(`${k}.data.checkin`, { date: formatDate(checkin.submitted_at, locale) }) : t(`${k}.data.noCheckin`)}</li>
          </ul>
        </div>
        {answered > 0 && <p className="text-xs text-fg-3">{t(`${k}.answeredCount`, { n: answered })}</p>}
      </CardBody>
    </Card>
  );
}
