import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { parseSteps, stepHref, stepLabel } from "@/lib/growth";
import { Card, CardBody } from "@/components/ui/card";

/**
 * Onboarding-Checkliste für neue Konten (Coach-Inhaber und Selbst-Tracker), aus echten Daten berechnet
 * (private.onboarding_steps). Verschwindet, sobald alle Schritte erledigt sind.
 */
export async function OnboardingChecklist({ orgId, kind, trialEnd }: { orgId: string; kind: "coach" | "personal"; trialEnd?: string | null }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_onboarding", { p_org: orgId });
  if (error) return null;
  const steps = parseSteps(data);
  const done = steps.filter((s) => s.done).length;
  if (steps.length === 0 || done === steps.length) return null;
  const planHref = kind === "personal" ? "/kunde/abo" : "/app/einstellungen/abo";
  return (
    <Card data-testid="onboarding-checklist" data-tour="checklist">
      <CardBody>
        <div className="mb-1 flex items-center justify-between gap-3">
          <h2 className="font-semibold">{t(kind === "personal" ? "growth.onboarding.titleSelf" : "growth.onboarding.titleCoach")}</h2>
          <span className="text-sm text-fg-2">{t("onboarding.steps.progress", { done, total: steps.length })}</span>
        </div>
        {trialEnd && <p className="mb-3 text-sm text-fg-2">{t("growth.onboarding.trialUntil", { date: formatDate(trialEnd, locale) })}</p>}
        <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-bg-2" role="progressbar" aria-label={t("onboarding.steps.title")} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
          <div className="h-full bg-gold" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
        <ul className={`grid gap-2 ${steps.length > 4 ? "sm:grid-cols-3 lg:grid-cols-5" : "sm:grid-cols-2"}`}>
          {steps.map((s) => (
            <li key={s.key}>
              <Link href={s.key === "plan" ? planHref : stepHref(s.key)} className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:border-gold/60">
                {s.done ? <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden /> : <Circle className="size-4 shrink-0 text-fg-3" aria-hidden />}
                <span className={s.done ? "text-fg-3 line-through" : ""}>{t(stepLabel(s.key))}</span>
              </Link>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
