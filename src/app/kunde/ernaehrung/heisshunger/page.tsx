import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, LineChart } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { isoDateInTz } from "@/server/training";
import { loadFrequentFoods, loadRemaining } from "@/server/nutri-tools";
import { cravingPattern, macroPuzzle, type CravingLog } from "@/lib/nutrition/tools";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { pageMetadata } from "@/lib/page-meta";
import { SosFlow } from "./sos";

export const generateMetadata = () => pageMetadata("cravingSos");

export default async function CravingSosPage() {
  const { clientId, user, membership } = await requireClient();
  if (membership.kind === "personal" && !(await loadOrgFeatures(membership.organizationId)).has("nutrition")) redirect("/kunde/abo?funktion=nutrition");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date());
  const [{ data: rows }, foods, remaining] = await Promise.all([
    supabase.from("craving_logs").select("logged_at, kind, intensity, after_intensity, outcome").eq("client_id", clientId).order("logged_at", { ascending: false }).limit(60),
    loadFrequentFoods(clientId, user.id, today),
    loadRemaining(clientId, today),
  ]);
  const logs: CravingLog[] = (rows ?? []).map((r) => ({ loggedAt: r.logged_at, kind: r.kind as CravingLog["kind"], intensity: r.intensity, afterIntensity: r.after_intensity, outcome: r.outcome as CravingLog["outcome"] }));
  const pattern = cravingPattern(logs);
  const alternatives = remaining && remaining.kcal >= 150 ? macroPuzzle({ ...remaining, kcal: Math.min(remaining.kcal, 300), carbs: Math.min(remaining.carbs, 35), fat: Math.min(remaining.fat, 12) }, foods, 2) : [];
  const fmt = new Intl.DateTimeFormat(locale, { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung/werkzeuge" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutriTools.hub.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("nutriTools.sos.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("nutriTools.sos.lead")}</p>
      </div>
      <SosFlow />
      {alternatives.length > 0 && (
        <Card data-testid="sos-alternatives">
          <CardHeader title={t("nutriTools.sos.alternatives")} />
          <CardBody>
            <ul className="space-y-1 text-sm">
              {alternatives.map((r) => (
                <li key={r.parts.map((p) => p.id).join("+")} className="break-words">
                  {r.parts.map((p) => `${p.amount} ${p.unit} ${p.name}`).join(" + ")} <span className="text-xs tabular-nums text-fg-3">({r.total.kcal} kcal · P {r.total.protein})</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
      <Card data-testid="sos-pattern">
        <CardHeader title={<span className="flex items-center gap-2"><LineChart className="size-4 text-gold" aria-hidden />{t("nutriTools.sos.pattern.title")}</span>} />
        <CardBody className="space-y-1 text-sm">
          {!pattern ? <p className="text-fg-2">{t("nutriTools.sos.pattern.tooFew")}</p> : (
            <>
              <p>{t("nutriTools.sos.pattern.text", { share: pattern.partShare, part: t(`nutriTools.sos.pattern.parts.${pattern.part}` as MessageKey), kind: t(`nutriTools.sos.pattern.kindsLower.${pattern.kind}` as MessageKey) })}</p>
              {pattern.mastered != null && <p className="text-fg-2">{t("nutriTools.sos.pattern.mastered", { pct: pattern.mastered })}</p>}
              {pattern.drop != null && pattern.drop > 0 && <p className="text-fg-2">{t("nutriTools.sos.pattern.drop", { n: pattern.drop.toLocaleString(locale) })}</p>}
            </>
          )}
        </CardBody>
      </Card>
      {logs.length > 0 && (
        <Card>
          <CardHeader title={t("nutriTools.sos.history")} />
          <ul className="divide-y divide-line text-sm">
            {logs.slice(0, 8).map((l) => (
              <li key={l.loggedAt} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-5 py-2">
                <span>{t(`nutriTools.sos.kinds.${l.kind}` as MessageKey)} · <span className="tabular-nums">{l.intensity}{l.afterIntensity != null ? ` → ${l.afterIntensity}` : ""}</span></span>
                <span className="text-xs text-fg-3">{fmt.format(new Date(l.loggedAt))}{l.outcome ? ` · ${t(`nutriTools.sos.outcomes.${l.outcome}` as MessageKey)}` : ""}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
