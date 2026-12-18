import { ShieldAlert } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { loadPlanWarnings } from "@/server/plan-warnings";

/** M17: Plan-Warnungen im Plan-Editor (nur bei Plänen mit Kunde). */
export async function PlanWarningsCard({ exerciseIds, clientId }: { exerciseIds: string[]; clientId: string }) {
  const [{ t }, w] = await Promise.all([getT(), loadPlanWarnings(exerciseIds, clientId)]);
  return (
    <Card data-testid="plan-warnings">
      <CardHeader title={<span className="flex items-center gap-2"><ShieldAlert className={w.count ? "size-4 text-warning" : "size-4 text-gold"} aria-hidden />{t("coachTools.warnings.title")}</span>}
        description={t("coachTools.warnings.lead", { name: w.clientName })} />
      <CardBody className="space-y-2 text-sm">
        {!w.hasData ? <p className="text-fg-3">{t("coachTools.warnings.noData")}</p> : w.count === 0 ? <p className="text-fg-2">{t("coachTools.warnings.none")}</p> : (
          <ul className="space-y-1.5">
            {w.limit.map((x) => (
              <li key={`l${x.id}`}><span className="font-medium">{x.name}</span> <span className="text-fg-2">{t("coachTools.warnings.limit", { areas: x.areas.map((a) => t(`compass.limits.areas.${a}` as MessageKey)).join(", ") })}</span></li>
            ))}
            {w.equipment.map((x) => (
              <li key={`e${x.id}`}><span className="font-medium">{x.name}</span> <span className="text-fg-2">{t("coachTools.warnings.equipment", { equipment: t(`training.equipments.${x.equipment}` as MessageKey) })}</span></li>
            ))}
          </ul>
        )}
        <p className="text-xs text-fg-3">{t("coachTools.warnings.hint")}</p>
      </CardBody>
    </Card>
  );
}
