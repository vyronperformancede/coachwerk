import Link from "next/link";
import { ListOrdered, Mail } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { WaitlistButtons } from "@/components/coach-growth/buttons";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("waitlist");

/** R3b: Warteliste der Coach-Website. Einträge sind Interessenten mit Status „Warteliste“, älteste zuerst. */
export default async function WaitlistPage() {
  const { membership } = await requirePermission("leads.manage");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const org = membership.organizationId;
  const [{ data: site }, { data: rows }] = await Promise.all([
    supabase.from("coach_sites").select("published, waitlist_enabled").eq("organization_id", org).maybeSingle(),
    supabase.from("leads").select("id, first_name, last_name, email, answers, created_at, referral_code_id").eq("organization_id", org).eq("status", "waitlist")
      .order("created_at").limit(300),
  ]);
  const list = rows ?? [];
  const on = !!site?.published && !!site.waitlist_enabled;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("coachGrowth.waitlist.title")} description={t("coachGrowth.waitlist.lead")}
        actions={<Link href="/app/website#warteliste" className={buttonClasses("secondary")}>{t("coachGrowth.waitlist.settings")}</Link>} />
      <Alert tone={on ? "success" : "info"}>{on ? t("coachGrowth.waitlist.on") : t("coachGrowth.waitlist.off")}</Alert>
      {list.length === 0 ? (
        <EmptyState icon={<ListOrdered className="size-6" aria-hidden />} title={t("coachGrowth.waitlist.emptyTitle")} text={t("coachGrowth.waitlist.emptyText")} />
      ) : (
        <Card data-testid="waitlist-list">
          <CardBody className="p-0">
            <ol className="divide-y divide-line">
              {list.map((l, i) => {
                const goal = typeof (l.answers as Record<string, unknown>)?.goal === "string" ? String((l.answers as Record<string, unknown>).goal) : null;
                return (
                  <li key={l.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-gold/50 font-semibold tabular-nums text-gold">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-medium">{`${l.first_name} ${l.last_name ?? ""}`.trim()}
                        {l.referral_code_id && <Badge tone="gold">{t("coachGrowth.waitlist.referred")}</Badge>}</p>
                      <p className="text-xs text-fg-3">{t("coachGrowth.waitlist.since", { date: formatDate(l.created_at, locale) })}</p>
                      {goal && <p className="mt-1 text-sm text-fg-2">{goal}</p>}
                      {l.email && <a href={`mailto:${l.email}`} className="mt-1 inline-flex min-h-9 items-center gap-1 text-sm text-gold hover:underline"><Mail className="size-4" aria-hidden />{l.email}</a>}
                    </div>
                    <WaitlistButtons id={l.id} />
                  </li>
                );
              })}
            </ol>
          </CardBody>
        </Card>
      )}
      <p className="text-xs text-fg-3">{t("coachGrowth.waitlist.note")}</p>
    </div>
  );
}
