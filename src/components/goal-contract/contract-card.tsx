import { CheckCircle2, FileSignature } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import type { ContractView } from "@/server/goal-contract";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";

/** N13: Zielvertrag mit Meilensteinen (Kunde und Coach). */
export async function ContractCard({ c, children }: { c: ContractView; children?: React.ReactNode }) {
  const { t, locale } = await getT();
  const nf = (n: number) => formatNumber(n, locale, 1);
  const k = "smart.contract";
  return (
    <Card data-testid="goal-contract">
      <CardHeader title={<span className="flex items-center gap-2"><FileSignature className="size-4 text-gold" aria-hidden />{c.title}</span>}
        description={t(`${k}.progress`, { reached: c.reached, total: c.total })}
        action={<Badge tone={c.status === "active" ? "gold" : c.status === "completed" ? "success" : "neutral"}>{t(`${k}.status.${c.status}` as MessageKey)}</Badge>} />
      <CardBody className="space-y-4">
        <p className="whitespace-pre-line text-sm">{c.goal}</p>
        <ol className="space-y-3">
          {c.milestones.map((m, i) => (
            <li key={i} className="space-y-1 text-sm" data-testid={m.reached ? "milestone-reached" : "milestone"}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 font-medium">
                  {m.reached ? <CheckCircle2 className="size-4 text-success" aria-label={t(`${k}.reached`)} /> : <span className="flex size-4 items-center justify-center rounded-full border border-line text-[10px] text-fg-3">{i + 1}</span>}
                  {m.label}
                </p>
                <span className={cn("text-xs", m.overdue ? "text-warning" : "text-fg-3")}>
                  {m.overdue ? t(`${k}.overdue`) : m.due ? t(`${k}.dueOn`, { date: formatDate(m.due, locale) }) : ""}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className={cn("h-full rounded-full", m.reached ? "bg-success" : "bg-gold")} style={{ width: `${m.pct}%` }} /></div>
              <p className="text-xs text-fg-3">
                {t(`${k}.metrics.${m.metric_key}` as MessageKey)}: {t(`${k}.msLine`, { start: nf(m.start), target: nf(m.target), current: m.current != null ? nf(m.current) : t(`${k}.noValue`) })}
              </p>
            </li>
          ))}
        </ol>
        <div className="space-y-1 border-t border-line pt-3 text-xs text-fg-2">
          <p>{t(`${k}.signedCoach`, { name: c.coachName ?? "–", date: formatDate(c.coach_signed_at.slice(0, 10), locale) })}</p>
          {c.client_signed_at ? <p data-testid="contract-signed">{t(`${k}.signedClient`, { name: c.client_signature ?? "", date: formatDate(c.client_signed_at.slice(0, 10), locale) })}</p>
            : <p className="text-warning">{t(`${k}.awaiting`)}</p>}
        </div>
        {children}
      </CardBody>
    </Card>
  );
}
