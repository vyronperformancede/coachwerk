import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { WEBHOOK_EVENTS } from "@/lib/api/keys";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { deleteWebhookAction, sendWebhookTestAction, updateWebhookAction } from "../../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("webhook");

const TONE = { pending: "neutral", sending: "info", success: "success", failed: "danger" } as const;

export default async function WebhookPage({ params, searchParams }: PageProps<"/app/integrationen/webhooks/[id]">) {
  await requireFeature("integrations");
  await requirePermission("organization.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sp = await searchParams;
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: h }, { data: deliveries }] = await Promise.all([
    supabase.from("webhook_endpoints").select("id, url, description, events, mode, secret, enabled, disabled_reason, consecutive_failures").eq("id", id).maybeSingle(),
    supabase.from("webhook_deliveries").select("id, event_type, status, attempts, response_status, last_error, next_attempt_at, delivered_at, created_at").eq("endpoint_id", id).order("created_at", { ascending: false }).limit(50),
  ]);
  if (!h) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/app/integrationen" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("integrations.title")}</Link>
      <PageHeader title={t("integrations.webhooks.detail")} description={h.url} />
      {sp.neu === "1" && <Alert tone="success">{t("integrations.webhooks.created")}</Alert>}
      {sp.test === "1" && <Alert tone="info">{t("integrations.webhooks.testQueued")}</Alert>}
      {h.disabled_reason === "failures" && !h.enabled && <Alert tone="warning">{t("integrations.webhooks.disabledFailures")}</Alert>}

      <Card>
        <CardHeader title={t("integrations.webhooks.secret")} description={t("integrations.webhooks.secretHint")} />
        <CardBody>
          <details>
            <summary className="cursor-pointer text-sm text-gold">{t("integrations.webhooks.showSecret")}</summary>
            <code data-testid="webhook-secret" className="mt-2 block break-all rounded bg-bg px-2 py-1 font-mono text-xs">{h.secret}</code>
          </details>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("integrations.webhooks.settings")} action={<Badge tone={h.mode === "live" ? "gold" : "info"}>{t(`integrations.modes.${h.mode}` as MessageKey)}</Badge>} />
        <CardBody>
          <ActionForm action={updateWebhookAction} submitLabel={t("common.save")} hidden={{ id: h.id }}>
            <Field label={t("integrations.webhooks.url")}>{(p) => <Input {...p} name="url" type="url" required maxLength={500} defaultValue={h.url} />}</Field>
            <Field label={t("integrations.webhooks.description")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="description" maxLength={200} defaultValue={h.description ?? ""} />}</Field>
            <fieldset>
              <legend className="text-sm font-medium">{t("integrations.webhooks.events")}</legend>
              <div className="grid gap-x-4 sm:grid-cols-2">
                {WEBHOOK_EVENTS.map((e) => <Checkbox key={e} name="events" value={e} label={e} defaultChecked={h.events.includes(e)} />)}
              </div>
            </fieldset>
            <Checkbox name="enabled" defaultChecked={h.enabled} label={t("integrations.webhooks.enabled")} />
          </ActionForm>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            <form action={sendWebhookTestAction}><input type="hidden" name="id" value={h.id} /><Button type="submit" variant="secondary">{t("integrations.webhooks.sendTest")}</Button></form>
            <form action={deleteWebhookAction}><input type="hidden" name="id" value={h.id} /><Button type="submit" variant="danger">{t("integrations.webhooks.delete")}</Button></form>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("integrations.webhooks.deliveries")} description={t("integrations.webhooks.deliveriesHint")} />
        <CardBody>
          {(deliveries ?? []).length === 0 ? <EmptyState title={t("integrations.webhooks.noDeliveries")} /> : (
            <ul className="divide-y divide-line text-sm" data-testid="webhook-deliveries">
              {(deliveries ?? []).map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs">{d.event_type}</p>
                    <p className="text-xs text-fg-3">{formatDateTime(d.created_at, locale)} · {t("integrations.webhooks.attempts", { count: d.attempts })}
                      {d.response_status ? ` · HTTP ${d.response_status}` : ""}{d.last_error ? ` · ${d.last_error}` : ""}
                      {d.status === "pending" && d.attempts > 0 ? ` · ${t("integrations.webhooks.retryAt", { date: formatDateTime(d.next_attempt_at, locale) })}` : ""}</p>
                  </div>
                  <Badge tone={TONE[d.status as keyof typeof TONE] ?? "neutral"}>{t(`integrations.webhooks.statuses.${d.status}` as MessageKey)}</Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-fg-3">{t("integrations.webhooks.jobHint")}</p>
        </CardBody>
      </Card>
    </div>
  );
}
