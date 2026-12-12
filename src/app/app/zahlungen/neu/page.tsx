import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadClientOptions, loadOrgTz } from "@/server/calendar";
import { loadPaymentSettings } from "@/server/payments";
import { addDaysIso, dayInTz } from "@/lib/calendar";
import { centsToInput } from "@/lib/money";
import { requestTime } from "@/lib/time";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { PaymentForm } from "@/components/payments/payment-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newCharge");
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);

export default async function NewPaymentPage({ searchParams }: PageProps<"/app/zahlungen/neu">) {
  const { membership } = await requirePermission("payments.manage");
  const { t } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const [clients, { data: contracts }, settings, tz] = await Promise.all([
    loadClientOptions(membership.organizationId),
    supabase.from("coaching_contracts").select("id, title, client_id, price_cents, status").in("status", ["pending", "active", "cancelled"]).order("created_at", { ascending: false }).limit(1000),
    loadPaymentSettings(membership.organizationId), loadOrgTz(membership.organizationId),
  ]);
  const contract = isUuid(sp.vertrag) ? contracts?.find((c) => c.id === sp.vertrag) : undefined;
  const clientId = contract?.client_id ?? (isUuid(sp.kunde) && clients.some((c) => c.id === sp.kunde) ? sp.kunde : undefined);
  const today = dayInTz(new Date(requestTime()), tz);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("payments.newPayment")} />
      <Card><CardBody>
        <PaymentForm clients={clients} contracts={contracts ?? []} defaults={{
          clientId, contractId: contract?.id, description: contract?.title, amount: centsToInput(contract?.price_cents),
          dueDate: addDaysIso(today, settings?.payment_terms_days ?? 14),
        }} />
      </CardBody></Card>
    </div>
  );
}
