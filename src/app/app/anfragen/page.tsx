import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { loadOrgTz } from "@/server/calendar";
import { agreeRequestAction, declineRequestAction, endCoachingAction, linkRequestAction, proposeSlotAction } from "@/server/marketplace-actions";
import { utcToZonedInput } from "@/lib/calendar";
import { defaultProposalStart, hasStarted } from "@/lib/marketplace";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { requestWhen } from "@/components/marketplace/request-time";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("requests");

const ACTIVE = ["open", "proposed", "scheduled", "agreed", "linked"];
const TONE: Record<string, "gold" | "warning" | "success" | "neutral" | "danger"> = {
  open: "gold", proposed: "warning", scheduled: "warning", agreed: "success", linked: "success", ended: "neutral", declined: "neutral", withdrawn: "neutral",
};

/** Anfragen aus „Coach finden“: Termin vorschlagen, ablehnen, nach dem Gespräch zustimmen. */
export default async function CoachRequestsPage() {
  await requireFeature("marketplace");
  const { membership } = await requirePermission("leads.manage");
  const { t, locale } = await getT();
  const org = membership.organizationId;
  const supabase = await createClient();
  const [tz, { data }] = await Promise.all([
    loadOrgTz(org),
    supabase.from("coach_requests")
      .select("id, status, message, created_at, lead_id, proposal_note, user_agreed_at, coach_agreed_at, closed_reason, client_id, imported_at, import_categories, lead:leads(first_name, last_name, email), appointment:appointments(starts_at, ends_at, meeting_url)")
      .eq("organization_id", org).order("created_at", { ascending: false }).limit(100),
  ]);
  const rows = data ?? [];
  const lastUrl = rows.map((r) => r.appointment?.meeting_url).find(Boolean) ?? "";
  const defaultStart = utcToZonedInput(defaultProposalStart(), tz);
  const active = rows.filter((r) => ACTIVE.includes(r.status));
  const closed = rows.filter((r) => !ACTIVE.includes(r.status));
  const name = (r: (typeof rows)[number]) => [r.lead?.first_name, r.lead?.last_name].filter(Boolean).join(" ") || "–";
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("marketplace.inbox.title")} description={t("marketplace.inbox.subtitle")} />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("marketplace.inbox.active")}</h2>
        {active.length === 0 ? <EmptyState title={t("marketplace.inbox.empty")} /> : active.map((r) => {
          const started = hasStarted(r.appointment?.starts_at);
          return (
            <Card key={r.id}>
              <CardBody className="space-y-3" data-testid="coach-request">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{name(r)}</p>
                    <p className="text-xs text-fg-3">{r.lead?.email} · {t("marketplace.inbox.received", { date: formatDate(r.created_at, locale, tz) })}</p>
                  </div>
                  <Badge tone={TONE[r.status]}>{t(`marketplace.inbox.status.${r.status}` as MessageKey)}</Badge>
                </div>
                <p className="whitespace-pre-line text-sm text-fg-2">{r.message}</p>
                {r.lead_id && <Link href={`/app/interessenten/${r.lead_id}`} className="text-sm text-gold hover:underline">{t("marketplace.inbox.lead")}</Link>}
                {r.appointment && ["proposed", "scheduled"].includes(r.status) && (
                  <p className="text-sm font-medium">{requestWhen(t, locale, r.appointment.starts_at, r.appointment.ends_at, tz)}{r.status === "proposed" && <span className="font-normal text-fg-3"> · {t("marketplace.inbox.waiting")}</span>}</p>
                )}
                {["open", "proposed"].includes(r.status) && (
                  <details className="rounded-lg border border-line p-3" open={r.status === "open"}>
                    <summary className="cursor-pointer text-sm font-medium">{t("marketplace.inbox.propose")}</summary>
                    <ActionForm action={proposeSlotAction} submitLabel={t("marketplace.inbox.propose")} hidden={{ id: r.id }} className="mt-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t("marketplace.inbox.start")} hint={t("calendar.timezoneNote", { tz })}>{(p) => <Input {...p} type="datetime-local" name="start" defaultValue={defaultStart} required />}</Field>
                        <Field label={t("marketplace.inbox.minutes")}>{(p) => (
                          <Select {...p} name="minutes" defaultValue="30">
                            {[15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{t("marketplace.inbox.minutesValue", { count: m })}</option>)}
                          </Select>
                        )}</Field>
                      </div>
                      <Field label={t("marketplace.inbox.url")}>{(p) => <Input {...p} type="url" name="url" defaultValue={lastUrl} placeholder="https://" required />}</Field>
                      <Field label={t("marketplace.inbox.note")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="note" rows={2} maxLength={500} />}</Field>
                    </ActionForm>
                  </details>
                )}
                {r.status === "scheduled" && (
                  <div className="space-y-2 rounded-lg border border-gold/50 p-3">
                    {r.user_agreed_at && <p className="text-sm text-gold">{t("marketplace.inbox.userAgreed")}</p>}
                    {r.coach_agreed_at ? <p className="text-sm">{t("marketplace.inbox.youAgreed")}</p>
                      : started ? <ActionForm action={agreeRequestAction} submitLabel={t("marketplace.inbox.agree")} hidden={{ id: r.id }} />
                      : <p className="text-xs text-fg-3">{t("marketplace.request.agreeAfter")}</p>}
                  </div>
                )}
                {r.status === "agreed" && (
                  <div className="space-y-2 rounded-lg border border-gold/50 p-3">
                    <Alert tone="success">{t("marketplace.inbox.agreedNext")}</Alert>
                    <p className="text-sm font-medium">{t("marketplace.inbox.linkTitle")}</p>
                    <p className="text-xs text-fg-3">{t("marketplace.inbox.linkHint")}</p>
                    <ActionForm action={linkRequestAction} submitLabel={t("marketplace.inbox.link")} hidden={{ id: r.id }}>
                      <Field label={t("marketplace.inbox.code")}>{(p) => <Input {...p} name="code" placeholder="A1-" autoComplete="off" required maxLength={20} />}</Field>
                    </ActionForm>
                  </div>
                )}
                {r.status === "linked" && (
                  <div className="space-y-2 rounded-lg border border-line p-3" data-testid="linked-request">
                    <p className="text-sm">{r.imported_at
                      ? (r.import_categories?.length
                        ? t("marketplace.inbox.importedList", { list: r.import_categories.map((c) => t(`marketplace.request.categories.${c}` as MessageKey)).join(", ") })
                        : t("marketplace.request.importedNone"))
                      : t("marketplace.inbox.importWaiting")}</p>
                    {r.client_id && <Link href={`/app/kunden/${r.client_id}`} className="text-sm text-gold hover:underline">{t("marketplace.inbox.toClient")}</Link>}
                  </div>
                )}
                {r.status === "linked" ? (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-fg-3">{t("marketplace.inbox.end")}</summary>
                    <ActionForm action={endCoachingAction} submitLabel={t("marketplace.inbox.end")} variant="secondary" hidden={{ id: r.id }} className="mt-2">
                      <Field label={t("marketplace.inbox.endReason")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="reason" rows={2} maxLength={500} />}</Field>
                    </ActionForm>
                  </details>
                ) : (
                <details className="text-sm">
                  <summary className="cursor-pointer text-fg-3">{t("marketplace.inbox.decline")}</summary>
                  <ActionForm action={declineRequestAction} submitLabel={t("marketplace.inbox.decline")} variant="secondary" hidden={{ id: r.id }} className="mt-2">
                    <Field label={t("marketplace.inbox.reason")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="reason" rows={2} maxLength={500} />}</Field>
                  </ActionForm>
                </details>
                )}
              </CardBody>
            </Card>
          );
        })}
      </section>
      {closed.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("marketplace.inbox.closed")}</h2>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {closed.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>{name(r)} <span className="text-fg-3">· {formatDate(r.created_at, locale, tz)}</span></span>
                <Badge tone={TONE[r.status]}>{t(`marketplace.inbox.status.${r.status}` as MessageKey)}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
