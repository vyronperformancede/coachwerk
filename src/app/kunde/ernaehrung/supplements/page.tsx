import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { isoDateInTz } from "@/lib/training-schedule";
import { loadSupplementDay, loadSupplements } from "@/server/nutrition-goals";
import { deleteOwnSupplementAction, saveOwnSupplementAction } from "@/server/nutrition-goals-actions";
import { SupplementChecklist } from "@/components/nutrition/supplement-checklist";
import { SupplementManager } from "@/components/nutrition/supplement-manager";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("supplements");

/** Supplement-Plan: heute abhaken und Plan bearbeiten (vom Coach angelegte Einträge sind gesperrt). */
export default async function SupplementsPage() {
  const { clientId, membership } = await requireClient();
  if (membership.kind === "personal" && !(await loadOrgFeatures(membership.organizationId)).has("nutrition")) redirect("/kunde/abo?funktion=nutrition");
  const { t } = await getT();
  const today = isoDateInTz(new Date());
  const [day, items] = await Promise.all([loadSupplementDay(clientId, today), loadSupplements(clientId)]);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/ernaehrung" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("diary.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("nutriGoals.supplements.pageTitle")}</h1>
        <p className="text-sm text-fg-3">{t("nutriGoals.supplements.subtitle")}</p>
      </div>
      {day.hasAny && <SupplementChecklist date={today} due={day.due} taken={day.taken} />}
      <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="supp-plan">
        <h2 id="supp-plan" className="mb-3 font-semibold">{t("nutriGoals.supplements.manage")}</h2>
        <SupplementManager items={items} save={saveOwnSupplementAction} remove={deleteOwnSupplementAction} />
      </section>
      <p className="text-xs text-fg-3">{t("nutriGoals.supplements.disclaimer")}</p>
    </div>
  );
}
