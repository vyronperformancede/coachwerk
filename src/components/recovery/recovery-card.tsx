import type { ReactNode } from "react";
import Link from "next/link";
import { HeartPulse } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { formatSleep, recoveryHistory, type Light, type Signal } from "@/lib/recovery/score";
import type { RecoveryState } from "@/server/recovery";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";

const DOT: Record<Light, string> = { green: "bg-success", yellow: "bg-warning", red: "bg-danger" };
const LEVEL = ["good", "lower", "low"] as const;

/** Ampel als Punkt (mit Text für Screenreader); `null` = keine Werte. */
export function LightDot({ light, label, size = "md" }: { light: Light | null; label: string; size?: "sm" | "md" | "lg" }) {
  const s = size === "lg" ? "size-10" : size === "md" ? "size-4" : "size-3";
  return (
    <span className={cn("inline-block shrink-0 rounded-full", s, light ? DOT[light] : "border border-line bg-surface-2")} role="img" aria-label={label} title={label} data-light={light ?? "none"} />
  );
}

/**
 * Erholungsampel des Tages mit den einzelnen Werten. `compact` für Training und Startseite,
 * `full` für die Erholungsseite und die (freigegebene) Coach-Ansicht mit 14-Tage-Verlauf.
 */
export async function RecoveryCard({ state, date, variant = "full", audience = "self", actions }: {
  state: RecoveryState; date: string; variant?: "full" | "compact"; audience?: "self" | "coach"; actions?: ReactNode;
}) {
  const { t, locale } = await getT();
  const { result } = state;
  const light = result.light;
  const lightName = light ? t(`recovery.lights.${light}`) : "–";
  const value = (s: Signal) => {
    if (s.metric === "feel") return t("recovery.feelLow");
    if (s.value == null) return "–";
    const v = s.metric === "sleep" ? formatSleep(s.value) : t(s.metric === "hrv" ? "recovery.units.ms" : "recovery.units.bpm", { value: s.value });
    const b = s.baseline == null ? null : s.metric === "sleep" ? formatSleep(s.baseline) : Math.round(s.baseline);
    return b == null ? v : `${v} · ${t("recovery.vsBaseline", { value: b })}`;
  };
  const history = variant === "full" ? recoveryHistory(state.logs, date, 14) : [];
  return (
    <Card data-testid="recovery-card" data-light={light ?? "none"}>
      <CardHeader
        title={<span className="inline-flex items-center gap-2"><HeartPulse className="size-4 text-gold" aria-hidden />{light ? t("recovery.cardTitle", { light: lightName }) : t("recovery.cardTitleNone")}</span>}
        action={variant === "compact" && audience === "self" ? <Link href="/kunde/erholung" className="inline-flex min-h-11 items-center text-sm text-gold">{t("recovery.open")}</Link> : undefined}
      />
      <CardBody className="space-y-3 text-sm">
        <div className="flex items-start gap-3">
          <LightDot light={light} label={lightName} size={variant === "full" ? "lg" : "md"} />
          <p className="min-w-0 text-fg-2">{t(`recovery.advice.${light ?? "none"}`)}</p>
        </div>
        {result.signals.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2" data-testid="recovery-signals">
            {result.signals.map((s) => (
              <li key={s.metric} className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
                <span className="min-w-0">
                  <span className="block font-medium">{t(`recovery.metrics.${s.metric}`)}</span>
                  <span className="block text-xs text-fg-3 [overflow-wrap:anywhere]">{value(s)}</span>
                </span>
                <span className="shrink-0 text-xs text-fg-3">{t(`recovery.levels.${LEVEL[s.level]}`)}</span>
              </li>
            ))}
          </ul>
        )}
        {result.learning && variant === "full" && <p className="text-xs text-fg-3">{t("recovery.learning")}</p>}
        {variant === "full" && (
          <div>
            <p className="mb-2 text-xs font-medium text-fg-3">{t("recovery.history")}</p>
            <ol className="flex flex-wrap gap-1.5" data-testid="recovery-history" aria-label={t("recovery.history")}>
              {history.map((h) => (
                <li key={h.date} className="flex flex-col items-center gap-1">
                  <LightDot light={h.light} size="sm" label={`${formatDate(h.date, locale)}: ${h.light ? t(`recovery.lights.${h.light}`) : "–"}`} />
                  <span className="text-[10px] text-fg-3 tabular-nums">{Number(h.date.slice(8))}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {actions}
      </CardBody>
    </Card>
  );
}
