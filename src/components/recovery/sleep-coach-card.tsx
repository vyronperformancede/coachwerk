import { Moon } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatSleep, type RecoveryLog } from "@/lib/recovery/score";
import { sleepCoach } from "@/lib/recovery/sleep-coach";
import { Card, CardBody } from "@/components/ui/card";

/** Schlaf-Coach auf /kunde/erholung: Schnitt, Vorwoche, Schlafschuld und ein bis drei Hinweise. */
export async function SleepCoachCard({ logs, today }: { logs: RecoveryLog[]; today: string }) {
  const { t } = await getT();
  const c = sleepCoach(logs, today);
  return (
    <Card data-testid="sleep-coach">
      <CardBody className="space-y-3 pt-5 text-sm">
        <h2 className="flex items-center gap-2 font-semibold"><Moon className="size-4 text-gold" aria-hidden />{t("healthSync.sleep.title")}</h2>
        {c.avg7 != null && c.nights >= 3 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-fg-2">
            <span className="font-medium text-fg">{t("healthSync.sleep.avg", { hours: formatSleep(c.avg7) })}</span>
            {c.avgPrev7 != null && <span>{t("healthSync.sleep.prev", { hours: formatSleep(c.avgPrev7) })}</span>}
            {c.debt > 0 && <span>{t("healthSync.sleep.debt", { hours: formatSleep(c.debt) })}</span>}
            <span className="text-fg-3">{t("healthSync.sleep.target")}</span>
          </div>
        )}
        <ul className="list-disc space-y-1 pl-5 text-fg-2">
          {c.tips.map((tip) => <li key={tip}>{t(`healthSync.sleep.tips.${tip}` as MessageKey)}</li>)}
        </ul>
      </CardBody>
    </Card>
  );
}
