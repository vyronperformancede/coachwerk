import { getT } from "@/i18n/server";
import { requireSuperAdmin } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { PlanForm } from "@/components/admin/plan-form";

export default async function AdminPlansPage() {
  await requireSuperAdmin();
  const { t } = await getT();
  const supabase = await createClient();
  const { data: plans } = await supabase.from("subscription_plans")
    .select("id, key, name, description, max_active_clients, max_staff, storage_mb, features, sort, is_public, contact_sales, plan_prices(interval, amount_cents, stripe_price_id)")
    .is("archived_at", null).order("sort");
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("admin.plans")} description={t("admin.plansText")} />
      <Alert tone="warning">{t("admin.pricesNotice")}</Alert>
      {(plans ?? []).map((p) => {
        const price = (iv: "month" | "year") => p.plan_prices.find((x) => x.interval === iv);
        const euro = (c: number | null | undefined) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));
        return (
          <PlanForm key={p.id} plan={{
            id: p.id, key: p.key, name: p.name, description: p.description ?? "", max_active_clients: p.max_active_clients, max_staff: p.max_staff,
            storage_mb: p.storage_mb, features: p.features, sort: p.sort, is_public: p.is_public, contact_sales: p.contact_sales,
            month_amount: euro(price("month")?.amount_cents), month_stripe: price("month")?.stripe_price_id ?? "",
            year_amount: euro(price("year")?.amount_cents), year_stripe: price("year")?.stripe_price_id ?? "",
          }} />
        );
      })}
    </div>
  );
}
