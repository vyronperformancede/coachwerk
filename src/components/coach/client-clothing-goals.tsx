import { Shirt } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { clothingProgress } from "@/lib/insights/patterns";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

/** N18: Kleidungs-Ziele des Kunden in der Kundenakte (nur lesen; erscheint nur, wenn es welche gibt). */
export async function ClientClothingGoals({ clientId }: { clientId: string }) {
  const supabase = await createClient();
  const { data: goals } = await supabase.from("clothing_goals").select("id, label, metric_key, start_value, target_value, achieved_at, fit_log").eq("client_id", clientId).order("created_at").limit(10);
  if (!goals?.length) return null;
  const keys = [...new Set(goals.map((g) => g.metric_key))];
  const { data: meas } = await supabase.from("body_measurements").select("metric_key, value, measured_on").eq("client_id", clientId).in("metric_key", keys).order("measured_on", { ascending: false }).limit(50);
  const { t, locale } = await getT();
  const k = "smart.insights.clothing";
  return (
    <Card data-testid="coach-clothing-goals">
      <CardHeader title={<span className="flex items-center gap-2"><Shirt className="size-4 text-gold" aria-hidden />{t(`${k}.title`)}</span>} />
      <CardBody className="space-y-3">
        {goals.map((g) => {
          const cur = meas?.find((m) => m.metric_key === g.metric_key);
          const current = cur ? Number(cur.value) : null;
          const pct = g.achieved_at ? 100 : clothingProgress(Number(g.start_value), Number(g.target_value), current);
          const log = Array.isArray(g.fit_log) ? (g.fit_log as { fit: string }[]) : [];
          return (
            <div key={g.id} className="space-y-1 text-sm">
              <p className="font-medium">{g.label} <span className="font-normal text-fg-3">· {t(`${k}.metrics.${g.metric_key}` as MessageKey)}</span></p>
              <div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} /></div>
              <p className="text-fg-2">
                {g.achieved_at ? t(`${k}.achieved`) : current != null ? t(`${k}.progress`, { pct, current: formatNumber(current, locale, 1), target: formatNumber(Number(g.target_value), locale, 1) }) : t(`${k}.noMeasure`)}
                {log.length > 0 && !g.achieved_at && <> · {t(`${k}.fit.${log.at(-1)!.fit}` as MessageKey)}</>}
              </p>
            </div>
          );
        })}
      </CardBody>
    </Card>
  );
}
