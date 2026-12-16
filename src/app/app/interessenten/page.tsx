import Link from "next/link";
import { BarChart3, FileText, Gift, Mail, Plus, UserPlus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requirePermission } from "@/server/auth";
import { LEAD_STATUSES, loadLeads, type LeadListItem, type LeadStatus } from "@/server/leads";
import { Card } from "@/components/ui/card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { pageMetadata } from "@/lib/page-meta";
import { quizScoreOfLead, type LeadTier } from "@/lib/lead-quiz";

const TIER_TONE: Record<LeadTier, "danger" | "warning" | "neutral"> = { hot: "danger", warm: "warning", cold: "neutral" };

export const generateMetadata = () => pageMetadata("leads");

const sourceLabel = (s: string, t: (k: MessageKey) => string) => (["manual", "form", "referral", "quiz"].includes(s) ? t(`leads.sources.${s}` as MessageKey) : s);

export default async function LeadsPage({ searchParams }: PageProps<"/app/interessenten">) {
  await requirePermission("leads.manage");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const view = sp.ansicht === "liste" ? "list" : "pipeline";
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const status = typeof sp.status === "string" && (LEAD_STATUSES as string[]).includes(sp.status) ? (sp.status as LeadStatus) : undefined;
  const [leads, due] = await Promise.all([loadLeads({ q, status: view === "list" ? status : undefined }), loadLeads({ followUpDue: true })]);

  const tier = (l: LeadListItem) => {
    const sc = quizScoreOfLead(l);
    return sc ? <Badge tone={TIER_TONE[sc.tier]}>{t(`leadQuiz.lead.tiers.${sc.tier}`)}</Badge> : null;
  };
  const card = (l: LeadListItem) => (
    <Link key={l.id} href={`/app/interessenten/${l.id}`} className="block rounded-lg border border-line bg-surface p-3 hover:border-gold/60">
      <p className="truncate text-sm font-medium">{l.first_name} {l.last_name}</p>
      <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-fg-3">
        <span>{sourceLabel(l.source, t)}</span>
        {tier(l)}
        <span>{t("leads.createdOn", { date: formatDate(l.created_at, locale) })}</span>
      </p>
      {l.follow_up_at && <p className="mt-1 text-xs text-gold">{t("leads.followUpOn", { date: formatDate(l.follow_up_at, locale) })}</p>}
    </Link>
  );

  return (
    <>
      <PageHeader title={t("leads.title")} description={t("leads.subtitle")} actions={
        <>
          <ButtonLink href="/app/interessenten/formulare" variant="secondary"><FileText className="size-4" aria-hidden />{t("leads.formsLink")}</ButtonLink>
          <ButtonLink href="/app/interessenten/neu"><Plus className="size-4" aria-hidden />{t("leads.newLead")}</ButtonLink>
        </>
      } />
      <nav aria-label={t("leads.title")} className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href="/app/interessenten/auswertung" className={buttonClasses("ghost", "sm")}><BarChart3 className="size-4" aria-hidden />{t("leads.statsLink")}</Link>
        <Link href="/app/interessenten/empfehlungen" className={buttonClasses("ghost", "sm")}><Gift className="size-4" aria-hidden />{t("leads.referralsLink")}</Link>
        <Link href="/app/interessenten/vorlagen" className={buttonClasses("ghost", "sm")}><Mail className="size-4" aria-hidden />{t("leads.templatesLink")}</Link>
      </nav>

      {due.length > 0 && (
        <Card className="mb-4 p-4">
          <h2 className="mb-2 text-sm font-semibold">{t("leads.followUpDue")}</h2>
          <ul className="flex flex-wrap gap-2">
            {due.slice(0, 12).map((l) => (
              <li key={l.id}><Link href={`/app/interessenten/${l.id}`} className="inline-flex items-center gap-2 rounded-full border border-gold/40 px-3 py-1 text-sm hover:bg-gold/10">
                {l.first_name} {l.last_name}<span className="text-xs text-fg-3">{formatDate(l.follow_up_at!, locale)}</span>
              </Link></li>
            ))}
          </ul>
        </Card>
      )}

      <form className="mb-4 flex flex-wrap items-center gap-2" role="search">
        <input type="hidden" name="ansicht" value={view === "list" ? "liste" : ""} />
        <Input name="q" defaultValue={q} placeholder={t("leads.searchPlaceholder")} aria-label={t("common.search")} className="max-w-xs" />
        <button type="submit" className={buttonClasses("secondary")}>{t("common.search")}</button>
        <div className="ml-auto flex gap-1" role="group">
          <Link href={`/app/interessenten${q ? `?q=${encodeURIComponent(q)}` : ""}`} aria-current={view === "pipeline" ? "page" : undefined}
            className={cn(buttonClasses(view === "pipeline" ? "secondary" : "ghost", "sm"))}>{t("leads.pipeline")}</Link>
          <Link href={`/app/interessenten?ansicht=liste${q ? `&q=${encodeURIComponent(q)}` : ""}`} aria-current={view === "list" ? "page" : undefined}
            className={cn(buttonClasses(view === "list" ? "secondary" : "ghost", "sm"))}>{t("leads.list")}</Link>
        </div>
      </form>

      {leads.length === 0 && !q && !status ? (
        <Card><EmptyState icon={<UserPlus className="size-6" />} title={t("leads.empty")} text={t("leads.emptyText")}
          action={<ButtonLink href="/app/interessenten/formulare/neu">{t("leads.forms.new")}</ButtonLink>} /></Card>
      ) : view === "pipeline" ? (
        <div className="-mx-4 overflow-x-auto px-4 pb-2">
          <div className="grid min-w-[1100px] grid-cols-7 gap-3">
            {LEAD_STATUSES.map((s) => {
              const items = leads.filter((l) => l.status === s);
              return (
                <section key={s} aria-label={t(`leads.statuses.${s}`)} className="rounded-xl border border-line bg-bg-2 p-2">
                  <h2 className="mb-2 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-fg-2">
                    {t(`leads.statuses.${s}`)}<Badge>{items.length}</Badge>
                  </h2>
                  <div className="space-y-2">
                    {items.length === 0 ? <p className="px-1 py-2 text-xs text-fg-3">{t("leads.noneInStatus")}</p> : items.slice(0, 50).map(card)}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        <Card>
          <div className="flex flex-wrap gap-1 border-b border-line p-2">
            <Link href={`/app/interessenten?ansicht=liste${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={buttonClasses(!status ? "secondary" : "ghost", "sm")}>{t("common.all")}</Link>
            {LEAD_STATUSES.map((s) => (
              <Link key={s} href={`/app/interessenten?ansicht=liste&status=${s}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={buttonClasses(status === s ? "secondary" : "ghost", "sm")}>{t(`leads.statuses.${s}`)}</Link>
            ))}
          </div>
          {leads.length === 0 ? <p className="p-4 text-sm text-fg-2">{t("leads.noneInStatus")}</p> : (
            <ul className="divide-y divide-line">
              {leads.map((l) => (
                <li key={l.id}>
                  <Link href={`/app/interessenten/${l.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{l.first_name} {l.last_name}</span>
                      <span className="block truncate text-xs text-fg-3">{l.email ?? "–"} · {sourceLabel(l.source, t)}</span>
                    </span>
                    {tier(l)}
                    <span className="text-xs text-fg-3">{formatDate(l.created_at, locale)}</span>
                    <Badge tone={l.status === "won" ? "success" : l.status === "rejected" ? "neutral" : "gold"}>{t(`leads.statuses.${l.status}`)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
