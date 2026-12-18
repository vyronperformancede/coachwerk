import Link from "next/link";
import { getT } from "@/i18n/server";
import { requireSuperAdmin } from "@/server/auth";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Card, CardBody } from "@/components/ui/card";
import { AdminPager, AdminSearch } from "@/components/admin/admin-search";
import { OrgStatusForm, OverridesForm } from "@/components/admin/admin-forms";
import { adminListQuery } from "@/lib/admin-query";
import { formatBytes, loadAdminOrgs } from "@/server/admin";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input, Select } from "@/components/ui/form";
import { assignAddonAction, assignLegacyPriceAction, removeOrgAddonAction } from "@/server/plan-extras-actions";
import { endGrantAction, extendTrialAction, grantPlanAction } from "@/server/admin-actions";

/** manual_until ist der Beginn des Folgetags (Europe/Berlin) – angezeigt wird der letzte gültige Tag. */
const lastDay = (iso: string) => new Date(new Date(iso).getTime() - 1000).toISOString();

export default async function AdminOrgsPage({ searchParams }: PageProps<"/admin/organisationen">) {
  await requireSuperAdmin(); // Layout und Seite rendern parallel – Prüfung auch hier
  const { t, locale } = await getT();
  const { q, page } = adminListQuery.parse(await searchParams);
  const { rows, hasMore } = await loadAdminOrgs(q, page);
  const supabase = await createClient();
  const ids = rows.map((o) => o.id);
  const [{ data: assigned }, { data: addons }, { data: legacy }, { data: plans }, { data: priceAssignments }] = await Promise.all([
    ids.length ? supabase.from("organization_addons").select("id, organization_id, quantity, ends_at, addon:plan_addons(name, archived_at)").in("organization_id", ids).order("created_at") : Promise.resolve({ data: [] }),
    supabase.from("plan_addons").select("id, name").is("archived_at", null).order("name"),
    supabase.from("plan_price_variants").select("id, label, interval, plan:subscription_plans(name)").eq("kind", "legacy").order("created_at"),
    supabase.from("subscription_plans").select("key, name").is("archived_at", null).order("sort"),
    ids.length ? supabase.from("organization_price_assignments").select("organization_id, variant_id").in("organization_id", ids) : Promise.resolve({ data: [] }),
  ]);
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={t("admin.orgs.title")} />
      <Alert tone="info">{t("admin.orgs.noDataAccess")}</Alert>
      <AdminSearch action="/admin/organisationen" query={q} label={t("admin.orgs.search")} submitLabel={t("common.search")} />
      {rows.length === 0 ? <EmptyState title={t("admin.orgs.empty")} /> : (
        <ul className="space-y-3">
          {rows.map((o) => (
            <li key={o.id}>
              <Card>
                <CardBody className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-semibold text-fg">{o.name} <span className="font-normal text-fg-3">/{o.slug}</span></h2>
                      <p className="text-xs text-fg-3">
                        {t("admin.orgs.owner")}: {o.owner?.name || "–"} {o.owner?.email ? `<${o.owner.email}>` : ""} · {t("admin.orgs.created")} {formatDate(o.createdAt, locale)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={o.status === "active" ? "success" : "danger"}>{t(`admin.orgs.statuses.${o.status}` as MessageKey)}</Badge>
                      {o.isDemo && <Badge>{t("admin.orgs.demo")}</Badge>}
                      {o.plan && <Badge tone="gold">{o.plan}{o.subscriptionStatus ? ` · ${t(`billing.statuses.${o.subscriptionStatus}` as MessageKey)}` : ""}</Badge>}
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                    <div><dt className="text-fg-3">{t("admin.orgs.clients")}</dt><dd className="tabular-nums">{formatNumber(o.activeClients, locale)}</dd></div>
                    <div><dt className="text-fg-3">{t("admin.orgs.staff")}</dt><dd className="tabular-nums">{formatNumber(o.staff, locale)}</dd></div>
                    <div><dt className="text-fg-3">{t("admin.orgs.storage")}</dt><dd className="tabular-nums">{formatBytes(o.storageBytes)}</dd></div>
                    <div><dt className="text-fg-3">{t("admin.orgs.plan")}</dt><dd>{o.trialEnd && o.subscriptionStatus === "trialing" ? t("admin.orgs.trialEnd", { date: formatDate(o.trialEnd, locale) }) : (o.plan ?? "–")}</dd></div>
                  </dl>
                  <div className="flex flex-wrap items-center gap-3"><OrgStatusForm orgId={o.id} status={o.status} /><Link href={`/admin/tarif-ansicht?org=${o.id}`} className="text-sm text-gold hover:underline">{t("adminOps.view.open")}</Link></div>
                  <details className="rounded-lg border border-line p-3" data-section="grant">
                    <summary className="cursor-pointer text-sm font-medium text-fg">
                      {t("admin.grants.section")}
                      {o.manualGrant && o.subscriptionStatus === "active" && (
                        <span className="ml-2 font-normal text-gold">
                          {t("admin.grants.current", { plan: o.plan ?? "–" })} · {o.manualUntil ? t("admin.grants.until", { date: formatDate(lastDay(o.manualUntil), locale) }) : t("admin.grants.unlimited")}
                        </span>
                      )}
                    </summary>
                    <div className="mt-3 space-y-4">
                      <p className="text-xs text-fg-3">{t("admin.grants.hint")}</p>
                      {o.liveStripe ? <Alert tone="info">{t("admin.grants.stripeLocked")}</Alert> : (
                        <>
                          <ActionForm action={grantPlanAction} submitLabel={t("admin.grants.grant")} variant="secondary" hidden={{ org: o.id }}>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <Field label={t("admin.grants.plan")}>{(p) => (
                                <Select {...p} name="plan" required defaultValue={o.plan ?? "enterprise"}>
                                  {(plans ?? []).map((pl) => <option key={pl.key} value={pl.key}>{pl.name}</option>)}
                                </Select>
                              )}</Field>
                              <Field label={t("admin.grants.untilLabel")} hint={t("admin.grants.untilHint")}>{(p) => <Input {...p} name="until" type="date" />}</Field>
                            </div>
                            <Field label={t("admin.grants.reason")}>{(p) => <Input {...p} name="reason" required minLength={5} maxLength={500} />}</Field>
                          </ActionForm>
                          {o.subscriptionStatus === "trialing" && (
                            <ActionForm action={extendTrialAction} submitLabel={t("admin.grants.extend")} variant="secondary" hidden={{ org: o.id }}>
                              <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
                                <Field label={t("admin.grants.days")}>{(p) => <Input {...p} name="days" type="number" min={1} max={365} defaultValue={14} required />}</Field>
                                <Field label={t("admin.grants.reason")}>{(p) => <Input {...p} name="reason" required minLength={5} maxLength={500} />}</Field>
                              </div>
                            </ActionForm>
                          )}
                          {o.manualGrant && o.subscriptionStatus === "active" && (
                            <ActionForm action={endGrantAction} submitLabel={t("admin.grants.end")} variant="secondary" hidden={{ org: o.id }}>
                              <Field label={t("admin.grants.reason")}>{(p) => <Input {...p} name="reason" required minLength={5} maxLength={500} />}</Field>
                            </ActionForm>
                          )}
                        </>
                      )}
                    </div>
                  </details>
                  <details className="rounded-lg border border-line p-3">
                    <summary className="cursor-pointer text-sm font-medium text-fg">{t("admin.orgs.overrides")}{o.overrides ? " ●" : ""}</summary>
                    <div className="mt-3"><OverridesForm orgId={o.id} values={o.overrides} /></div>
                  </details>
                  <details className="rounded-lg border border-line p-3">
                    <summary className="cursor-pointer text-sm font-medium text-fg">{t("planExtras.orgSection")}</summary>
                    <div className="mt-3 space-y-4">
                      <ul className="space-y-2 text-sm">
                        {(assigned ?? []).filter((a) => a.organization_id === o.id).map((a) => (
                          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-fg">
                              {a.quantity} × {a.addon?.name ?? "–"}{a.addon?.archived_at ? ` (${t("planExtras.archived")})` : ""}
                              {a.ends_at ? ` · ${t("planExtras.until", { date: formatDate(a.ends_at, locale) })}` : ""}
                            </span>
                            <ActionForm action={removeOrgAddonAction} submitLabel={t("planExtras.remove")} variant="secondary" hidden={{ id: a.id }} />
                          </li>
                        ))}
                      </ul>
                      {(addons ?? []).length > 0 ? (
                        <ActionForm action={assignAddonAction} submitLabel={t("planExtras.assign")} variant="secondary" hidden={{ org: o.id }} resetOnSuccess>
                          <div className="grid gap-3 sm:grid-cols-3">
                            <Field label={t("planExtras.addon")}>{(p) => (
                              <Select {...p} name="addon" required>{(addons ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
                            )}</Field>
                            <Field label={t("planExtras.quantity")}>{(p) => <Input {...p} name="quantity" type="number" min={1} max={100} defaultValue={1} required />}</Field>
                            <Field label={t("planExtras.fields.endsOn")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="ends_on" type="date" />}</Field>
                          </div>
                          <Field label={t("planExtras.fields.note")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="note" maxLength={500} />}</Field>
                        </ActionForm>
                      ) : <p className="text-xs text-fg-3">{t("planExtras.noAddons")}</p>}
                      {(legacy ?? []).length > 0 && (
                        <ActionForm action={assignLegacyPriceAction} submitLabel={t("common.save")} variant="secondary" hidden={{ org: o.id }}>
                          <Field label={t("planExtras.legacyPrice")} hint={t("planExtras.legacyHint")}>{(p) => (
                            <Select {...p} name="variant" defaultValue={(priceAssignments ?? []).find((x) => x.organization_id === o.id)?.variant_id ?? ""}>
                              <option value="">{t("planExtras.standardPrice")}</option>
                              {(legacy ?? []).map((v) => <option key={v.id} value={v.id}>{v.plan?.name} · {v.label} ({t(v.interval === "month" ? "billing.monthly" : "billing.yearly")})</option>)}
                            </Select>
                          )}</Field>
                        </ActionForm>
                      )}
                    </div>
                  </details>
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <AdminPager base="/admin/organisationen" query={q} page={page} hasMore={hasMore} prevLabel={t("common.previous")} nextLabel={t("common.next")} label={t("admin.pagination")} />
    </div>
  );
}
