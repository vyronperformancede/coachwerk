import Link from "next/link";
import { cookies } from "next/headers";
import { ChevronRight, FlaskConical, Moon, PersonStanding } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { isoDateInTz } from "@/server/training";
import { loadDayData } from "@/server/insights";
import { sleepSummary } from "@/lib/everyday/everyday";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { pageMetadata } from "@/lib/page-meta";
import { BreathingCard, LargeViewCard, SnacksCard } from "./everyday-cards";

export const generateMetadata = () => pageMetadata("everyday");

const hm = (min: number) => ({ h: Math.floor(min / 60), m: min % 60 });

export default async function EverydayPage({ searchParams }: PageProps<"/kunde/alltag">) {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const today = isoDateInTz(new Date());
  const supabase = await createClient();
  const [{ days }, { data: snack }, jar] = await Promise.all([
    loadDayData(clientId, today, 60),
    supabase.from("move_snack_settings").select("enabled, from_hour, to_hour, every_min, weekdays_only").eq("client_id", clientId).maybeSingle(),
    cookies(),
  ]);
  const sleep = sleepSummary(days);
  const autoStart = (await searchParams).snack === "1";
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("everyday.hub.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("everyday.hub.lead")}</p>
      </div>
      <Card data-testid="everyday-sleep">
        <CardHeader title={<span className="flex items-center gap-2"><Moon className="size-4 text-gold" aria-hidden />{t("everyday.sleep.title")}</span>} description={t("everyday.sleep.lead")} />
        <CardBody className="space-y-3">
          {sleep.nights === 0 ? <p className="text-sm text-fg-2">{t("everyday.sleep.none")}</p> : (
            <>
              <div className="flex flex-wrap gap-2">
                {sleep.avgMin != null && <span className="rounded-full border border-line px-3 py-1 text-sm tabular-nums">{t("everyday.sleep.avg", hm(sleep.avgMin))}</span>}
                {sleep.avgQuality != null && <span className="rounded-full border border-line px-3 py-1 text-sm tabular-nums">{t("everyday.sleep.quality", { q: sleep.avgQuality.toLocaleString(locale) })}</span>}
                {sleep.spreadMin != null && <span className="rounded-full border border-line px-3 py-1 text-sm tabular-nums">{t("everyday.sleep.spread", hm(sleep.spreadMin))}</span>}
              </div>
              <ul className="space-y-2 text-sm">
                {sleep.tips.map((k) => <li key={k} className="rounded-lg border border-line bg-surface-2 px-3 py-2">{t(`everyday.sleep.tips.${k}` as MessageKey)}</li>)}
              </ul>
            </>
          )}
          <p className="text-xs text-fg-3">{t("everyday.sleep.disclaimer")}</p>
        </CardBody>
      </Card>
      <BreathingCard />
      <SnacksCard today={today} autoStart={autoStart}
        initial={snack ?? { enabled: false, from_hour: 9, to_hour: 17, every_min: 60, weekdays_only: true }} />
      <Link href="/kunde/alltag/selbstversuch" data-testid="experiment-link"
        className="flex min-h-11 items-center gap-3 rounded-xl border border-gold/40 bg-surface px-4 py-3 hover:border-gold">
        <FlaskConical className="size-5 shrink-0 text-gold" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{t("everyday.experiment.title")}</span>
          <span className="line-clamp-2 block text-xs text-fg-3">{t("everyday.experiment.lead")}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-fg-3" aria-hidden />
      </Link>
      <Link href="/kunde/alltag/haltung" data-testid="posture-link"
        className="flex min-h-11 items-center gap-3 rounded-xl border border-gold/40 bg-surface px-4 py-3 hover:border-gold">
        <PersonStanding className="size-5 shrink-0 text-gold" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{t("everyday.posture.title")}</span>
          <span className="line-clamp-2 block text-xs text-fg-3">{t("everyday.posture.lead")}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-fg-3" aria-hidden />
      </Link>
      <LargeViewCard initial={jar.get("cw_size")?.value === "large"} />
    </div>
  );
}
