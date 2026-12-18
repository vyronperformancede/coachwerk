import { Check, EyeOff, Lock, Minus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireSuperAdmin } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { loadConsumerPlans } from "@/server/billing";
import { loadEnabledFlags } from "@/server/flags";
import { planView, type ViewRole, type ViewState } from "@/lib/admin-ops/plan-view";
import { sectionOf } from "@/components/layout/nav-config";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { buttonClasses } from "@/components/ui/button";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminPlanView");

const ROLES: ViewRole[] = ["coach", "client", "self"];
const ICON: Record<ViewState, typeof Check> = { included: Check, locked: Lock, unavailable: Minus, flagOff: EyeOff };
const TONE = { included: "success", locked: "warning", unavailable: "neutral", flagOff: "neutral" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface OrgView { id: string; name: string; kind: "coach" | "personal"; status: string; plan: string | null; subscriptionStatus: string | null; features: string[] }

export default async function PlanViewPage({ searchParams }: PageProps<"/admin/tarif-ansicht">) {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: coachData }, consumerPlans, flags] = await Promise.all([
    // Nur buchbare Tarife (wie im Menü der Kunden), keine internen Test- oder Sondertarife
    supabase.from("subscription_plans").select("key, name, features, sort").eq("audience", "coach").eq("is_public", true).is("archived_at", null).order("sort"),
    loadConsumerPlans(), loadEnabledFlags(),
  ]);
  const coachPlans = coachData ?? [];
  let org: OrgView | null = null;
  if (typeof sp.org === "string" && UUID.test(sp.org)) {
    const { data } = await supabase.rpc("admin_org_view", { p_org: sp.org });
    org = (data as unknown as OrgView | null) ?? null;
  }
  const roleParam = ROLES.find((r) => r === sp.rolle);
  const role: ViewRole = org ? (org.kind === "personal" ? "self" : roleParam === "client" ? "client" : "coach") : roleParam ?? "coach";
  const plans = role === "self" ? consumerPlans : coachPlans;
  const planKey = typeof sp.tarif === "string" ? sp.tarif : plans[0]?.key;
  const plan = plans.find((p) => p.key === planKey) ?? plans[0];
  const features = new Set(org ? org.features : plan?.features ?? []);
  const items = planView(role, features, plans.map((p) => ({ key: p.key, name: p.name, features: p.features, sort: p.sort })), flags);
  const sections = Array.from(new Set(items.map((i) => sectionOf(i.item))));
  const sectionLabel = (s: string) => (s === "main" ? t("adminOps.view.groups.main") : s === "footer" ? t("adminOps.view.groups.bottom") : t(`navMenu.groups.${s}` as MessageKey));
  const stateLabel = (s: ViewState, planName?: string) =>
    s === "included" ? t("adminOps.view.included") : s === "locked" ? t("adminOps.view.locked", { plan: planName ?? "" }) : s === "flagOff" ? t("adminOps.view.flagOff") : t("adminOps.view.unavailable");
  const count = (s: ViewState) => formatNumber(items.filter((i) => i.state === s).length, locale);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={org ? t("adminOps.view.orgTitle", { name: org.name }) : t("adminOps.view.title")} description={t("adminOps.view.lead")} />
      {org ? (
        <Alert tone="info">{t("adminOps.view.orgLead", { plan: org.plan ?? t("adminOps.view.noPlan"), status: org.subscriptionStatus ? t(`billing.statuses.${org.subscriptionStatus}` as MessageKey) : "–" })}</Alert>
      ) : (
        <Card>
          <CardBody>
            <form method="get" className="flex flex-wrap items-end gap-3" data-testid="plan-view-form">
              <label className="grid gap-1 text-sm">
                <span className="text-fg-2">{t("adminOps.view.role")}</span>
                <Select name="rolle" defaultValue={role}>
                  {ROLES.map((r) => <option key={r} value={r}>{t(`adminOps.view.roles.${r}`)}</option>)}
                </Select>
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-fg-2">{t("adminOps.view.plan")}</span>
                <Select name="tarif" defaultValue={plan?.key}>
                  {coachPlans.length > 0 && role !== "self" && coachPlans.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
                  {role === "self" && consumerPlans.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
                </Select>
              </label>
              <button type="submit" className={buttonClasses("secondary")}>{t("reports.apply")}</button>
            </form>
          </CardBody>
        </Card>
      )}
      <div className="flex flex-wrap gap-2 text-sm">
        <Badge tone="success">{t("adminOps.view.countIncluded", { count: count("included") })}</Badge>
        <Badge tone="warning">{t("adminOps.view.countLocked", { count: count("locked") })}</Badge>
      </div>
      <div className="grid gap-4 md:grid-cols-2" data-testid="plan-view">
        {sections.map((s) => (
          <Card key={s}>
            <CardHeader title={sectionLabel(s)} />
            <CardBody>
              <ul className="divide-y divide-line text-sm">
                {items.filter((i) => sectionOf(i.item) === s).map(({ item, state, planName }) => {
                  const Icon = ICON[state];
                  return (
                    <li key={item.href} className={`flex items-center justify-between gap-3 py-2 ${state === "included" ? "" : "text-fg-3"}`}>
                      <span>{t(item.label)}</span>
                      <Badge tone={TONE[state]}><Icon aria-hidden className="mr-1 size-3" />{stateLabel(state, planName)}</Badge>
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
        ))}
      </div>
      <p className="text-xs text-fg-3">{t("adminOps.view.privacy")}</p>
    </div>
  );
}
