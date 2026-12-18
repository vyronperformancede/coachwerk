import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadAnswers, loadCheckin, loadFeedback } from "@/server/checkins";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { AttachmentList, formatAnswer } from "@/components/checkins/answers";
import { CheckinStatusBadge } from "@/components/checkins/status-badge";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { CheckinForm } from "./checkin-form";
import { pageMetadata } from "@/lib/page-meta";
import { loadVoiceNote, voiceCheckinOffer } from "@/server/voice-checkin";
import { voiceQuestions } from "@/lib/ai/voice-checkin-prompt";
import type { VoiceOffer } from "@/components/checkins/voice-checkin";
import { loadDayData } from "@/server/insights";
import { weekSummary } from "@/lib/insights/week-summary";

export const generateMetadata = () => pageMetadata("checkin");

export default async function ClientCheckinPage({ params }: PageProps<"/kunde/check-ins/[id]">) {
  const { clientId, membership } = await requireClient();
  const { id } = await params;
  const { t, locale } = await getT();
  const supabase = await createClient();
  const checkin = await loadCheckin(supabase, id);
  if (!checkin || checkin.client_id !== clientId) notFound();
  const today = isoDateInTz(new Date(requestTime()));
  const [{ answers, attachments }, feedback] = await Promise.all([loadAnswers(supabase, id), loadFeedback(supabase, id)]);
  const editable = checkin.status === "open" || checkin.status === "submitted";
  // Check-in per Sprache: nur, wenn der Coach es anbietet und es Fragen gibt, die sich per Sprache beantworten lassen
  let voice: VoiceOffer = null;
  if (editable && voiceQuestions(checkin.questions).length) {
    const offer = await voiceCheckinOffer(membership.organizationId);
    if (offer.offered) {
      const note = offer.consent ? await loadVoiceNote(checkin.id) : null;
      voice = { state: offer.consent ? "ready" : "consent", summary: note?.summary ?? null, points: note?.points ?? [], transcript: note?.transcript ?? null };
    }
  }

  // N14: eigene Wochenbilanz vor dem Abschicken (respektiert „Kalorien/Gewicht ausblenden“)
  let weekLines: string[] | undefined;
  if (editable) {
    const [data, { data: hide }] = await Promise.all([
      loadDayData(clientId, today, 14),
      supabase.from("client_nutrition_settings").select("hide_calories, hide_body_weight").eq("client_id", clientId).maybeSingle(),
    ]);
    const s = weekSummary(data.days, data.weighIns);
    const nf = (n: number, d = 0) => formatNumber(n, locale, d);
    weekLines = [];
    if (s.trainings) weekLines.push(t("smart.checkinPreview.trainings", { n: s.trainings }));
    if (s.loggedDays) {
      weekLines.push(t("smart.checkinPreview.logged", { n: s.loggedDays }));
      if (!hide?.hide_calories && s.avgKcal != null) weekLines.push(t("smart.checkinPreview.kcal", { kcal: nf(s.avgKcal), protein: nf(s.avgProtein ?? 0) }));
    }
    if (!hide?.hide_body_weight && s.weightChange != null) weekLines.push(t("smart.checkinPreview.weight", { change: `${s.weightChange > 0 ? "+" : ""}${nf(s.weightChange, 1)}` }));
    if (s.avgMood != null || s.avgSleep != null) {
      weekLines.push(t("smart.checkinPreview.daily", { mood: s.avgMood != null ? nf(s.avgMood, 1) : "–", energy: s.avgEnergy != null ? nf(s.avgEnergy, 1) : "–", sleep: s.avgSleep != null ? nf(s.avgSleep, 1) : "–" }));
    }
  }

  return (
    <>
      <Link href="/kunde/check-ins" className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {t("checkinClient.title")}</Link>
      <PageHeader title={checkin.title}
        description={<span className="flex flex-wrap items-center gap-2">{t("checkins.due", { date: formatDate(checkin.due_date, locale) })}
          <CheckinStatusBadge status={checkin.status} dueDate={checkin.due_date} today={today} t={t} /></span>} />

      {feedback.length > 0 && (
        <Card className="mb-6">
          <CardHeader title={t("checkinClient.feedback")} />
          <CardBody>
            <ul className="space-y-3" data-testid="client-feedback">
              {feedback.map((f) => (
                <li key={f.id} className="rounded-lg border border-line p-3">
                  <p className="mb-1 text-xs text-fg-3">{f.author} · {formatDateTime(f.created_at, locale)}</p>
                  {f.kind === "text" && <p className="whitespace-pre-wrap text-sm">{f.body}</p>}
                  {f.kind === "audio" && f.file_id && <audio controls preload="none" src={`/api/files/${f.file_id}`} className="w-full" />}
                  {f.kind === "video" && f.file_id && <video controls preload="none" playsInline src={`/api/files/${f.file_id}`} className="w-full rounded" />}
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      {editable ? (
        <>
          {checkin.status === "submitted" && <Alert tone="info" className="mb-4">{t("checkinClient.editHint")}</Alert>}
          <CheckinForm id={checkin.id} status={checkin.status} questions={checkin.questions} initialAnswers={answers}
            initialAttachments={attachments} initialNote={checkin.client_note ?? ""} initialCall={checkin.call_requested} voice={voice} weekLines={weekLines} />
        </>
      ) : (
        <>
          <Alert tone="info" className="mb-4">{t("checkinClient.locked")}</Alert>
          <Card>
            <CardHeader title={t("checkinClient.yourAnswers")} />
            <dl className="divide-y divide-line">
              {checkin.questions.map((q) => (
                <div key={q.key} className="px-5 py-3">
                  <dt className="text-sm text-fg-2">{q.label}</dt>
                  <dd className="mt-1 text-sm">
                    {q.kind === "photo" || q.kind === "file"
                      ? <AttachmentList files={attachments.filter((a) => a.question_key === q.key)} t={t} size="sm" />
                      : <span className="whitespace-pre-wrap">{formatAnswer(q, answers[q.key], t, locale)}</span>}
                  </dd>
                </div>
              ))}
              {checkin.client_note && (
                <div className="px-5 py-3"><dt className="text-sm text-fg-2">{t("checkinClient.note")}</dt><dd className="mt-1 whitespace-pre-wrap text-sm">{checkin.client_note}</dd></div>
              )}
            </dl>
          </Card>
        </>
      )}
    </>
  );
}
