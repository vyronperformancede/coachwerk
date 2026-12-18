import { redirect } from "next/navigation";
import { Baby, TriangleAlert } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadEnabledFlags } from "@/server/flags";
import { isoDateInTz } from "@/server/training";
import { PREGNANCY_TIPS, WARNING_SIGNS, pregnancyStatus } from "@/lib/everyday/pregnancy";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { PregnancyForm } from "./pregnancy-form";

export const generateMetadata = () => pageMetadata("pregnancy");

export default async function PregnancyPage() {
  const { clientId } = await requireClient();
  if (!(await loadEnabledFlags()).has("module.pregnancy")) redirect("/kunde");
  const { t } = await getT();
  const today = isoDateInTz(new Date());
  const supabase = await createClient();
  const { data } = await supabase.from("pregnancy_profiles").select("due_date").eq("client_id", clientId).maybeSingle();
  const status = data ? pregnancyStatus(data.due_date, today) : null;
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("everyday.pregnancy.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("everyday.pregnancy.lead")}</p>
      </div>
      {status && (
        <Card data-testid="pregnancy-status">
          <CardBody className="flex items-center gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-full border border-gold/60 text-gold"><Baby className="size-7" aria-hidden /></span>
            <div>
              <p className="text-xl font-semibold">{t("everyday.pregnancy.week", { w: status.weeks, d: status.days })}</p>
              <p className="text-sm text-fg-2">{t("everyday.pregnancy.weekLong", { w: status.weeks + 1 })} · {t("everyday.pregnancy.trimester", { n: status.trimester })}</p>
              {status.daysToDue >= 0 && <p className="text-sm text-fg-3">{t("everyday.pregnancy.toDue", { n: status.daysToDue })}</p>}
            </div>
          </CardBody>
        </Card>
      )}
      {status?.over && <Alert tone="warning">{t("everyday.pregnancy.over")}</Alert>}
      {status && (
        <>
          <Card data-testid="pregnancy-training">
            <CardHeader title={t("everyday.pregnancy.trainingTitle")} />
            <CardBody className="space-y-2">
              {PREGNANCY_TIPS[status.trimester].map((k) => <p key={k} className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm">{t(`everyday.pregnancy.tips.${k}` as MessageKey)}</p>)}
              <p className="rounded-lg border border-gold/40 bg-gold/5 px-3 py-2 text-sm">
                {status.extraKcal ? t("everyday.pregnancy.kcal", { n: status.extraKcal }) : t("everyday.pregnancy.kcalNone")}
              </p>
            </CardBody>
          </Card>
          <Card data-testid="pregnancy-warn">
            <CardHeader title={<span className="flex items-center gap-2"><TriangleAlert className="size-4 text-danger" aria-hidden />{t("everyday.pregnancy.warnTitle")}</span>} />
            <CardBody>
              <ul className="grid gap-1 text-sm sm:grid-cols-2">
                {WARNING_SIGNS.map((k) => <li key={k} className="before:mr-2 before:text-danger before:content-['•']">{t(`everyday.pregnancy.warn.${k}`)}</li>)}
              </ul>
            </CardBody>
          </Card>
        </>
      )}
      <Card>
        <CardBody>
          <PregnancyForm initial={data?.due_date ?? ""} active={!!data} />
          <p className="mt-3 text-xs text-fg-3">{t("everyday.pregnancy.privacy")}</p>
        </CardBody>
      </Card>
    </div>
  );
}
