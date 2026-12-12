import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { publicEnv } from "@/lib/env";
import { API_SCOPES, WEBHOOK_EVENTS } from "@/lib/api/keys";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { SecretResultForm } from "@/components/integrations/secret-form";
import { createApiKeyAction, createWebhookAction, revokeApiKeyAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("integrations");

export default async function IntegrationsPage() {
  await requireFeature("integrations");
  const { membership } = await requirePermission("organization.manage");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const org = membership.organizationId;
  const [{ data: keys }, { data: hooks }, { data: logs }] = await Promise.all([
    supabase.from("api_keys").select("id, name, prefix, mode, scopes, rate_limit_per_min, expires_at, revoked_at, last_used_at, created_at").eq("organization_id", org).order("created_at", { ascending: false }),
    supabase.from("webhook_endpoints").select("id, url, description, events, mode, enabled, disabled_reason, consecutive_failures").eq("organization_id", org).order("created_at"),
    supabase.from("api_request_logs").select("id, method, path, status, duration_ms, created_at, api_keys(name)").eq("organization_id", org).order("created_at", { ascending: false }).limit(50),
  ]);
  const now = new Date().getTime();
  const base = `${publicEnv.NEXT_PUBLIC_SITE_URL}/api/v1`;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("integrations.title")} description={t("integrations.subtitle")} />
      <Alert tone="info">{t("integrations.healthNote")}</Alert>

      <Card>
        <CardHeader title={t("integrations.keys.title")} description={t("integrations.keys.hint")} />
        <CardBody className="space-y-5">
          {(keys ?? []).length === 0 ? <EmptyState title={t("integrations.keys.empty")} /> : (
            <ul className="divide-y divide-line" data-testid="api-keys">
              {(keys ?? []).map((k) => {
                const expired = k.expires_at && new Date(k.expires_at).getTime() <= now;
                return (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="font-medium">{k.name} <Badge tone={k.mode === "live" ? "gold" : "info"}>{t(`integrations.modes.${k.mode}` as MessageKey)}</Badge>{" "}
                        {k.revoked_at ? <Badge tone="danger">{t("integrations.keys.revoked")}</Badge> : expired ? <Badge tone="warning">{t("integrations.keys.expired")}</Badge> : null}</p>
                      <p className="font-mono text-xs text-fg-3">{k.prefix}_…</p>
                      <p className="text-xs text-fg-3">{k.scopes.join(", ")} · {t("integrations.keys.ratePerMin", { count: k.rate_limit_per_min })}</p>
                      <p className="text-xs text-fg-3">{k.last_used_at ? t("integrations.keys.lastUsed", { date: formatDateTime(k.last_used_at, locale) }) : t("integrations.keys.neverUsed")}
                        {k.expires_at && ` · ${t("integrations.keys.expires", { date: formatDateTime(k.expires_at, locale) })}`}</p>
                    </div>
                    {!k.revoked_at && (
                      <form action={revokeApiKeyAction}><input type="hidden" name="id" value={k.id} />
                        <Button type="submit" variant="danger" size="sm" aria-label={t("integrations.keys.revokeNamed", { name: k.name })}>{t("integrations.keys.revoke")}</Button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <details className="rounded-lg border border-line p-4">
            <summary className="cursor-pointer text-sm font-semibold">{t("integrations.keys.create")}</summary>
            <div className="mt-3">
              <SecretResultForm action={createApiKeyAction} submitLabel={t("integrations.keys.createSubmit")}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("integrations.keys.name")}>{(p) => <Input {...p} name="name" required maxLength={80} placeholder={t("integrations.keys.namePlaceholder")} />}</Field>
                  <Field label={t("integrations.mode")} hint={t("integrations.modeHint")}>{(p) => (
                    <Select {...p} name="mode" defaultValue="test"><option value="test">{t("integrations.modes.test")}</option><option value="live">{t("integrations.modes.live")}</option></Select>
                  )}</Field>
                  <Field label={t("integrations.keys.expiry")}>{(p) => (
                    <Select {...p} name="expires" defaultValue="90">
                      {["30", "90", "365", "0"].map((d) => <option key={d} value={d}>{d === "0" ? t("integrations.keys.noExpiry") : t("integrations.keys.days", { count: Number(d) })}</option>)}
                    </Select>
                  )}</Field>
                  <Field label={t("integrations.keys.rate")}>{(p) => <Input {...p} name="rate" type="number" min={10} max={600} defaultValue={120} />}</Field>
                </div>
                <fieldset>
                  <legend className="text-sm font-medium">{t("integrations.keys.scopes")}</legend>
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    {API_SCOPES.map((s) => <Checkbox key={s} name="scopes" value={s} defaultChecked={s.endsWith(":read")} label={`${s} – ${t(`integrations.scopes.${s.replace(":", "_")}` as MessageKey)}`} />)}
                  </div>
                </fieldset>
              </SecretResultForm>
            </div>
          </details>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("integrations.webhooks.title")} description={t("integrations.webhooks.hint")} />
        <CardBody className="space-y-5">
          {(hooks ?? []).length === 0 ? <EmptyState title={t("integrations.webhooks.empty")} /> : (
            <ul className="divide-y divide-line" data-testid="webhooks">
              {(hooks ?? []).map((h) => (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <Link href={`/app/integrationen/webhooks/${h.id}`} className="break-all font-medium text-gold hover:underline">{h.url}</Link>
                    <p className="text-xs text-fg-3">{h.description ? `${h.description} · ` : ""}{h.events.join(", ")}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Badge tone={h.mode === "live" ? "gold" : "info"}>{t(`integrations.modes.${h.mode}` as MessageKey)}</Badge>
                    <Badge tone={h.enabled ? "success" : "warning"}>{h.enabled ? t("integrations.webhooks.active") : h.disabled_reason ? t("integrations.webhooks.autoDisabled") : t("integrations.webhooks.inactive")}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <details className="rounded-lg border border-line p-4">
            <summary className="cursor-pointer text-sm font-semibold">{t("integrations.webhooks.create")}</summary>
            <div className="mt-3">
              <ActionForm action={createWebhookAction} submitLabel={t("integrations.webhooks.createSubmit")}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("integrations.webhooks.url")} hint={t("integrations.webhooks.urlHint")}>{(p) => <Input {...p} name="url" type="url" required maxLength={500} placeholder="https://" />}</Field>
                  <Field label={t("integrations.mode")}>{(p) => (
                    <Select {...p} name="mode" defaultValue="test"><option value="test">{t("integrations.modes.test")}</option><option value="live">{t("integrations.modes.live")}</option></Select>
                  )}</Field>
                  <Field label={t("integrations.webhooks.description")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="description" maxLength={200} />}</Field>
                </div>
                <fieldset>
                  <legend className="text-sm font-medium">{t("integrations.webhooks.events")}</legend>
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    {WEBHOOK_EVENTS.map((e) => <Checkbox key={e} name="events" value={e} label={e} />)}
                  </div>
                </fieldset>
              </ActionForm>
            </div>
          </details>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("integrations.docs.title")} />
        <CardBody className="space-y-3 text-sm text-fg-2">
          <p>{t("integrations.docs.base")} <code className="break-all font-mono text-xs text-fg">{base}</code></p>
          <p>{t("integrations.docs.auth")}</p>
          <pre tabIndex={0} className="overflow-x-auto rounded bg-bg p-3 font-mono text-xs text-fg">{`curl -H "Authorization: Bearer vyr_test_…" ${base}/clients?limit=10`}</pre>
          <p>{t("integrations.docs.openapi")} <a href="/api/v1/openapi.json" className="text-gold underline" target="_blank" rel="noreferrer">/api/v1/openapi.json</a></p>
          <p>{t("integrations.docs.limits")}</p>
          <p>{t("integrations.docs.testMode")}</p>
          <p>{t("integrations.docs.signature")}</p>
          <pre tabIndex={0} className="overflow-x-auto rounded bg-bg p-3 font-mono text-xs text-fg">{`// Node.js
const [t, v1] = header.split(",").map((p) => p.split("=")[1]);
const expected = crypto.createHmac("sha256", secret).update(\`\${t}.\${rawBody}\`).digest("hex");
const valid = crypto.timingSafeEqual(Buffer.from(v1, "hex"), Buffer.from(expected, "hex"))
  && Math.abs(Date.now() / 1000 - Number(t)) < 300;`}</pre>
          <p>{t("integrations.docs.zapier")}</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("integrations.logs.title")} description={t("integrations.logs.hint")} />
        <CardBody>
          {(logs ?? []).length === 0 ? <EmptyState title={t("integrations.logs.empty")} /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="api-logs">
                <thead><tr className="text-left text-xs text-fg-3">
                  <th className="py-1 pr-3 font-medium">{t("integrations.logs.time")}</th><th className="py-1 pr-3 font-medium">{t("integrations.logs.key")}</th>
                  <th className="py-1 pr-3 font-medium">{t("integrations.logs.request")}</th><th className="py-1 pr-3 font-medium">{t("integrations.logs.status")}</th>
                  <th className="py-1 text-right font-medium">ms</th>
                </tr></thead>
                <tbody>
                  {(logs ?? []).map((l) => (
                    <tr key={l.id} className="border-t border-line">
                      <td className="whitespace-nowrap py-1.5 pr-3 text-xs">{formatDateTime(l.created_at, locale)}</td>
                      <td className="py-1.5 pr-3 text-xs">{l.api_keys?.name ?? "–"}</td>
                      <td className="py-1.5 pr-3 font-mono text-xs">{l.method} {l.path}</td>
                      <td className="py-1.5 pr-3"><Badge tone={l.status < 300 ? "success" : l.status === 429 ? "warning" : "danger"}>{l.status}</Badge></td>
                      <td className="py-1.5 text-right text-xs">{l.duration_ms}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
