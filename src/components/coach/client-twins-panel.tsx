import Link from "next/link";
import { Users } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import { loadTwins } from "@/server/coach-insights";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

/** N15: Klienten-Zwillinge in der Kundenakte (nur Coach). */
export async function ClientTwinsPanel({ clientId, today }: { clientId: string; today: string }) {
  const { t, locale } = await getT();
  const twins = await loadTwins(clientId, today);
  const nf = (n: number, d = 0) => formatNumber(n, locale, d);
  return (
    <Card data-testid="client-twins">
      <CardHeader title={<span className="flex items-center gap-2"><Users className="size-4 text-gold" aria-hidden />{t("smart.coach.twins.title")}</span>} description={t("smart.coach.twins.lead")} />
      <CardBody>
        {twins.length ? (
          <ul className="space-y-3">
            {twins.map((tw) => (
              <li key={tw.id} className="rounded-lg border border-line p-3 text-sm" data-testid="client-twin">
                <p className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/app/kunden/${tw.id}`} className="font-medium hover:text-gold">{tw.name}</Link>
                  <span className="text-xs text-gold">{t("smart.coach.twins.similar", { pct: tw.score })} · {t("smart.coach.twins.weeks", { n: tw.weeks })}</span>
                </p>
                <p className="mt-1 text-fg-2">
                  {[tw.kg12w != null ? t("smart.coach.twins.kg", { kg: `${tw.kg12w > 0 ? "+" : ""}${nf(tw.kg12w, 1)}` }) : null,
                    tw.checkinRate != null ? t("smart.coach.twins.checkins", { pct: nf(tw.checkinRate * 100) }) : null,
                    tw.plan ? t("smart.coach.twins.plan", { plan: tw.plan }) : null].filter(Boolean).join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-fg-2">{t("smart.coach.twins.empty")}</p>}
      </CardBody>
    </Card>
  );
}
