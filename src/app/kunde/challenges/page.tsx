import type { Metadata } from "next";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "Challenges" };

export default async function ClientChallengesPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  // RLS: nur aktive/beendete Challenges der eigenen Organisation bzw. eigener Gruppen
  const [{ data: rows }, { data: mine }] = await Promise.all([
    supabase.from("challenges").select("id, title, metric, starts_on, ends_on, status").neq("status", "draft").order("starts_on", { ascending: false }).limit(100),
    supabase.from("challenge_participants").select("challenge_id").eq("client_id", clientId),
  ]);
  const joined = new Set((mine ?? []).map((m) => m.challenge_id));
  return (
    <div className="space-y-6">
      <PageHeader title={t("clientChallenges.title")} description={t("clientChallenges.subtitle")} />
      {!rows?.length ? <EmptyState icon={<Trophy className="size-6" aria-hidden />} title={t("clientChallenges.empty")} /> : (
        <Card><ul className="divide-y divide-line">
          {rows.map((c) => (
            <li key={c.id}><Link href={`/kunde/challenges/${c.id}`} className="flex min-h-14 flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-surface-2">
              <span className="min-w-0"><span className="block font-medium">{c.title}</span>
                <span className="text-sm text-fg-3">{t(`challenges.metrics.${c.metric}` as MessageKey)} · {formatDate(c.starts_on, locale)} – {formatDate(c.ends_on, locale)}</span></span>
              <span className="flex gap-2">
                {joined.has(c.id) && <Badge tone="gold">{t("clientChallenges.joined")}</Badge>}
                {c.status === "ended" && <Badge tone="info">{t("challenges.status.ended")}</Badge>}
              </span>
            </Link></li>
          ))}
        </ul></Card>
      )}
    </div>
  );
}
