import Link from "next/link";
import { notFound } from "next/navigation";
import { Flag, Phone, Trash2 } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDate, formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadAnswers, loadCheckin, loadFeedback, loadPreviousCheckin } from "@/server/checkins";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { CheckinStatusBadge } from "@/components/checkins/status-badge";
import { AttachmentList, DeltaBadge, formatAnswer } from "@/components/checkins/answers";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { deleteFeedbackAction, deleteOpenCheckinAction, setCheckinStatusAction, setFollowupAction } from "../actions";
import { FeedbackComposer, TaskFromCheckinForm } from "./review-forms";
import { loadDictationMode } from "@/server/dictation";
import { CheckinCockpit } from "@/components/checkins/cockpit";
import { sortByUrgency } from "@/lib/checkins/urgency";
import { ButtonLink } from "@/components/ui/button";
import { loadEntitlements } from "@/server/billing";
import { aiStatus } from "@/server/ai";
import { CheckinAssistant } from "@/components/ai/checkin-assistant";
import { VoiceNoteCard } from "@/components/checkins/voice-note-card";
import { loadVoiceNote } from "@/server/voice-checkin";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("checkin");

export default async function CheckinReviewPage({ params, searchParams }: PageProps<"/app/check-ins/[id]">) {
  const { permissions, membership } = await requirePermission("checkins.manage");
  const { id } = await params;
  const sp = await searchParams;
  const { t, locale } = await getT();
  const supabase = await createClient();
  const checkin = await loadCheckin(supabase, id);
  if (!checkin) notFound();
  const today = isoDateInTz(new Date(requestTime()));
  // Urlaubsvertretung: Check-in bearbeiten ja, Kundenakte/KI/Aufgaben nein
  const cover = (await supabase.rpc("client_access_mode", { p_client: checkin.client_id })).data === "cover";
  const [{ answers, attachments }, previous, feedback, { data: tasks }, { data: queue }] = await Promise.all([
    loadAnswers(supabase, id),
    loadPreviousCheckin(supabase, checkin.client_id, checkin.due_date, id),
    loadFeedback(supabase, id),
    supabase.from("tasks").select("id, title, status, audience").eq("source_type", "checkin").eq("source_id", id).order("created_at"),
    supabase.from("checkins").select("id, status, due_date, submitted_at, call_requested, needs_followup").eq("status", "submitted").limit(200),
  ]);
  // Nächster zu bearbeitender Check-in nach gewählter Sortierung (Standard: Dringlichkeit)
  const ordered = sp.sort === "faelligkeit"
    ? [...(queue ?? [])].sort((a, b) => a.due_date.localeCompare(b.due_date))
    : sortByUrgency(queue ?? [], requestTime(), today);
  const next = ordered.find((c) => c.id !== id) ?? null;
  const qs = `?f=${typeof sp.f === "string" ? encodeURIComponent(sp.f) : "submitted"}&sort=${sp.sort === "faelligkeit" ? "faelligkeit" : "dringlichkeit"}`;
  const client = checkin.clients as { first_name: string; last_name: string } | null;
  const clientName = client ? `${client.first_name} ${client.last_name}`.trim() : "";
  const hasSubmission = checkin.status !== "open" || Object.keys(answers).length > 0;
  // KI-Assistent: nur mit Anbieter, Tariffunktion (inkl. globalem Schalter) und für eingereichte Check-ins
  const aiIncluded = !cover && aiStatus().available && checkin.status !== "open"
    && Boolean((await loadEntitlements(membership.organizationId))?.features.includes("ai_assistant"));
  const [aiSettings, aiConsent] = aiIncluded ? await Promise.all([
    supabase.from("organization_ai_settings").select("enabled").eq("organization_id", membership.organizationId).maybeSingle().then((r) => Boolean(r.data?.enabled)),
    supabase.rpc("client_ai_consent", { p_client: checkin.client_id }).then((r) => Boolean(r.data)),
  ]) : [false, false];

  // Check-in per Sprache: Text + Zusammenfassung (RLS zeigt sie dem Team erst nach dem Einreichen)
  const voiceNote = checkin.status !== "open" ? await loadVoiceNote(id) : null;

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <Link href={`/app/check-ins${qs}`} className="inline-block text-sm text-fg-2 hover:text-fg">← {t("checkins.review.back")}</Link>
        <span className="flex flex-wrap items-center gap-2">
          {!cover && <ButtonLink href={`/app/videos/aufnahme?kunde=${checkin.client_id}&kontext=checkin&id=${id}`} variant="secondary" size="sm">{t("recorder.forCheckin")}</ButtonLink>}
          {next ? <ButtonLink href={`/app/check-ins/${next.id}${qs}`} variant="secondary" size="sm">{t("cockpit.next", { count: ordered.filter((c) => c.id !== id).length })} →</ButtonLink>
            : <span className="text-sm text-fg-3">{t("cockpit.noNext")}</span>}
        </span>
      </div>
      <PageHeader
        title={<>{checkin.title} · {cover ? clientName : <Link href={`/app/kunden/${checkin.client_id}`} className="hover:text-gold">{clientName}</Link>}</>}
        description={<span className="flex flex-wrap items-center gap-2">
          <span>{t("checkins.due", { date: formatDate(checkin.due_date, locale) })}</span>
          {checkin.submitted_at && <span>· {t("checkins.submittedAt", { date: formatDateTime(checkin.submitted_at, locale) })}</span>}
          <CheckinStatusBadge status={checkin.status} dueDate={checkin.due_date} today={today} t={t} />
          {checkin.call_requested && <Badge tone="gold"><Phone className="mr-1 size-3" aria-hidden />{t("checkins.callRequested")}</Badge>}
          {checkin.needs_followup && <Badge tone="warning"><Flag className="mr-1 size-3" aria-hidden />{t("checkins.followup")}</Badge>}
        </span>}
        actions={
          <div className="flex flex-wrap gap-2">
            {checkin.status === "submitted" && <StatusButton id={id} status="reviewed" label={t("checkins.review.markReviewed")} variant="secondary" />}
            {(checkin.status === "submitted" || checkin.status === "reviewed") && <StatusButton id={id} status="completed" label={t("checkins.review.complete")} />}
            {(checkin.status === "reviewed" || checkin.status === "completed") && <StatusButton id={id} status="open" label={t("checkins.review.reopen")} variant="ghost" />}
            <form action={setFollowupAction}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="value" value={checkin.needs_followup ? "0" : "1"} />
              <Button type="submit" variant="secondary"><Flag className="size-4" aria-hidden />{checkin.needs_followup ? t("checkins.review.followupOff") : t("checkins.review.followupOn")}</Button>
            </form>
            {checkin.status === "open" && (
              <form action={deleteOpenCheckinAction}>
                <input type="hidden" name="id" value={id} />
                <Button type="submit" variant="ghost" aria-label={t("checkins.review.deleteOpen")}><Trash2 className="size-4" aria-hidden /></Button>
              </form>
            )}
          </div>
        }
      />
      {cover && <Alert tone="info" className="mb-3">{t("substitution.coverHint")}</Alert>}
      <p className="mb-4 text-xs text-fg-3">{t("checkins.review.noMedicalHint")}</p>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {voiceNote && <VoiceNoteCard note={voiceNote} t={t} />}
          {checkin.client_note && (
            <Alert tone="info" title={t("checkins.review.clientNote")}><p className="whitespace-pre-wrap">{checkin.client_note}</p></Alert>
          )}
          <Card>
            <CardHeader title={t("checkins.review.answers")}
              description={previous ? t("checkins.review.compare", { date: formatDate(previous.due_date, locale) }) : t("checkins.review.noPrevious")} />
            {!hasSubmission ? (
              <CardBody><p className="text-sm text-fg-3">{t("checkins.status.open")}</p></CardBody>
            ) : (
              <dl className="divide-y divide-line" data-testid="checkin-answers">
                {checkin.questions.map((q) => {
                  const isFile = q.kind === "photo" || q.kind === "file";
                  const cur = attachments.filter((a) => a.question_key === q.key);
                  const prev = previous?.attachments.filter((a) => a.question_key === q.key) ?? [];
                  return (
                    <div key={q.key} className="grid gap-2 px-5 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                      <dt className="text-sm text-fg-2">{q.label}</dt>
                      <dd className="text-sm">
                        {isFile ? (
                          <div className="flex flex-wrap gap-6">
                            <div>{cur.length ? <AttachmentList files={cur} t={t} /> : <span className="text-fg-3">{t("checkins.review.noAnswer")}</span>}</div>
                            {prev.length > 0 && (
                              <div>
                                <p className="mb-1 text-xs text-fg-3">{formatDate(previous!.due_date, locale)}</p>
                                <AttachmentList files={prev} t={t} />
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                            <span className="whitespace-pre-wrap font-medium">{formatAnswer(q, answers[q.key], t, locale)}</span>
                            {previous && q.kind !== "long_text" && q.kind !== "short_text" && (
                              <span className="text-xs text-fg-3">{t("checkins.review.previous")}: {formatAnswer(q, previous.answers[q.key], t, locale)}</span>
                            )}
                            <DeltaBadge current={answers[q.key]} previous={previous?.answers[q.key]} locale={locale} />
                          </div>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {aiIncluded && (
            <Card>
              <CardHeader title={t("ai.panel.title")} />
              <CardBody>
                {!aiSettings ? (
                  <Alert tone="info">
                    {t("ai.panel.orgDisabled")}
                    {permissions.has("organization.manage") && <> <Link href="/app/einstellungen#ki-assistent" className="text-gold underline underline-offset-2">{t("ai.panel.orgDisabledAdmin")}</Link></>}
                  </Alert>
                ) : !aiConsent ? (
                  <Alert tone="info">{t("ai.panel.noConsent", { name: client?.first_name ?? "" })}</Alert>
                ) : <CheckinAssistant checkinId={id} />}
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title={t("checkins.review.feedback")} />
            <CardBody className="space-y-4">
              {!feedback.length ? <p className="text-sm text-fg-3">{t("checkins.review.noFeedback")}</p> : (
                <ul className="space-y-3" data-testid="feedback-list">
                  {feedback.map((f) => (
                    <li key={f.id} className="rounded-lg border border-line p-3">
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs text-fg-3">
                        <span>{f.author} · {formatDateTime(f.created_at, locale)}</span>
                        <form action={deleteFeedbackAction}>
                          <input type="hidden" name="id" value={f.id} />
                          <input type="hidden" name="checkinId" value={id} />
                          <button type="submit" className="min-h-8 px-1 hover:text-danger" aria-label={t("common.delete")}><Trash2 className="size-3.5" aria-hidden /></button>
                        </form>
                      </div>
                      {f.kind === "text" && <p className="whitespace-pre-wrap text-sm">{f.body}</p>}
                      {f.kind === "audio" && f.file_id && <audio controls preload="none" src={`/api/files/${f.file_id}`} className="w-full" />}
                      {f.kind === "video" && f.file_id && <video controls preload="none" src={`/api/files/${f.file_id}`} className="w-full rounded" />}
                    </li>
                  ))}
                </ul>
              )}
              <FeedbackComposer checkinId={id} clientId={checkin.client_id} dictation={await loadDictationMode(membership.organizationId)} textOnly={cover} />
            </CardBody>
          </Card>
          {!cover && <Card>
            <CardHeader title={t("checkins.review.createTask")} />
            <CardBody className="space-y-3">
              {!!tasks?.length && (
                <ul className="space-y-1 text-sm">
                  {tasks.map((tk) => <li key={tk.id} className="flex justify-between gap-2"><span>{tk.title}</span><Badge>{t(`tasks.statuses.${tk.status}` as MessageKey)}</Badge></li>)}
                </ul>
              )}
              <TaskFromCheckinForm checkinId={id} />
            </CardBody>
          </Card>}
        </div>
      </div>

      {!cover && <>
        <h2 className="mb-3 mt-8 text-lg font-semibold">{t("cockpit.title")}</h2>
        <CheckinCockpit clientId={checkin.client_id} dueDate={checkin.due_date} previousDue={previous?.due_date ?? null} today={today}
          canNotesInternal={permissions.has("clients.notes_internal")} permissions={permissions} />
      </>}
    </>
  );
}

function StatusButton({ id, status, label, variant = "primary" }: { id: string; status: string; label: string; variant?: "primary" | "secondary" | "ghost" }) {
  return (
    <form action={setCheckinStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" variant={variant}>{label}</Button>
    </form>
  );
}
