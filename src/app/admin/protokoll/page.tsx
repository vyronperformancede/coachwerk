import { z } from "zod";
import { getT } from "@/i18n/server";
import { requireSuperAdmin } from "@/server/auth";
import { formatDateTime } from "@/i18n/format";
import { PageHeader } from "@/components/ui/feedback";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { AdminSearch } from "@/components/admin/admin-search";
import { createClient } from "@/lib/supabase/server";

/** Plattformaktionen, deren Metadaten (z. B. Begründung) angezeigt werden dürfen – Mandanten-Metadaten bleiben verborgen. */
const PLATFORM_ENTITIES = new Set(["organization", "user", "system_setting", "system_settings", "feature_flags", "organization_entitlement_overrides", "subscription_plans"]);
const query = z.object({ q: z.string().trim().regex(/^[a-z0-9_.]*$/).max(60).catch("").default("") });

export default async function AdminLogsPage({ searchParams }: PageProps<"/admin/protokoll">) {
  await requireSuperAdmin(); // Layout und Seite rendern parallel – Prüfung auch hier
  const { t, locale } = await getT();
  const { q } = query.parse(await searchParams);
  const supabase = await createClient();
  let audit = supabase.from("audit_logs").select("id, organization_id, actor_id, action, entity_type, entity_id, metadata, created_at").order("created_at", { ascending: false }).limit(100);
  if (q) audit = audit.like("action", `${q}%`);
  const [{ data: logs }, { data: errors }] = await Promise.all([
    audit,
    supabase.from("error_events").select("id, route, kind, digest, method, context, created_at").order("created_at", { ascending: false }).limit(100),
  ]);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("admin.logs.title")} />
      <Card>
        <CardHeader title={t("admin.logs.audit")} />
        <CardBody className="space-y-3">
          <AdminSearch action="/admin/protokoll" query={q} label={t("admin.logs.filter")} submitLabel={t("common.search")} />
          {(logs ?? []).length === 0 ? <p className="text-sm text-fg-3">{t("admin.logs.empty")}</p> : (
            <div tabIndex={0} className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-fg-3"><tr><th className="py-2 pr-3 font-medium">{t("admin.logs.when")}</th><th className="pr-3 font-medium">{t("admin.logs.action")}</th><th className="pr-3 font-medium">{t("admin.logs.entity")}</th><th className="font-medium">{t("admin.logs.context")}</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {(logs ?? []).map((l) => {
                    const meta = l.metadata as Record<string, unknown> | null;
                    const reason = PLATFORM_ENTITIES.has(l.entity_type) && typeof meta?.reason === "string" ? meta.reason : "";
                    return (
                      <tr key={l.id} className="align-top">
                        <td className="whitespace-nowrap py-2 pr-3 text-fg-2">{formatDateTime(l.created_at, locale)}</td>
                        <td className="pr-3 font-mono text-xs text-fg">{l.action}</td>
                        <td className="pr-3 text-fg-2">{l.entity_type}{l.entity_id ? <span className="block font-mono text-[11px] text-fg-3">{l.entity_id}</span> : null}</td>
                        <td className="text-fg-2">{reason}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("admin.logs.errors")} description={t("admin.logs.errorsHint")} />
        <CardBody>
          {(errors ?? []).length === 0 ? <p className="text-sm text-fg-3">{t("admin.logs.empty")}</p> : (
            <div tabIndex={0} className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-fg-3"><tr><th className="py-2 pr-3 font-medium">{t("admin.logs.when")}</th><th className="pr-3 font-medium">{t("admin.logs.route")}</th><th className="pr-3 font-medium">{t("admin.logs.kind")}</th><th className="font-medium">Digest</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {(errors ?? []).map((e) => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap py-2 pr-3 text-fg-2">{formatDateTime(e.created_at, locale)}</td>
                      <td className="pr-3 font-mono text-xs text-fg">{e.method ? `${e.method} ` : ""}{e.route}{e.context ? <span className="text-fg-3"> · {e.context}</span> : null}</td>
                      <td className="pr-3 text-fg-2">{e.kind}</td>
                      <td className="font-mono text-xs text-fg-3">{e.digest ?? "–"}</td>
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
