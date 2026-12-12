import Link from "next/link";
import { Award, Trophy } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("challenges");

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
  // Abzeichen: beendete Challenges, an denen teilgenommen wurde (Ziel erreicht oder abgeschlossen)
  const endedJoined = (rows ?? []).filter((c) => c.status === "ended" && joined.has(c.id)).slice(0, 30);
  const { data: targets } = endedJoined.length ? await supabase.from("challenges").select("id, target").in("id", endedJoined.map((c) => c.id)) : { data: [] as { id: string; target: number | null }[] };
  const badges = await Promise.all(endedJoined.map(async (c) => {
    const { data: lb } = await supabase.rpc("challenge_leaderboard", { p_challenge: c.id });
    const value = Number((lb ?? []).find((r) => r.is_me)?.value ?? 0);
    const target = targets?.find((x) => x.id === c.id)?.target;
    return { id: c.id, title: c.title, reached: target ? value >= Number(target) : false };
  }));
  return (
    <div className="space-y-6">
      <PageHeader title={t("clientChallenges.title")} description={t("clientChallenges.subtitle")} />
      {badges.length > 0 && (
        <Card><CardBody>
          <h2 className="mb-3 font-medium">{t("clientChallenges.badges")}</h2>
          <ul className="flex flex-wrap gap-3" data-testid="badges">
            {badges.map((b) => (
              <li key={b.id} className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${b.reached ? "border-gold text-gold" : "border-line text-fg-2"}`}>
                <Award className="size-4" aria-hidden />{b.title} · {b.reached ? t("clientChallenges.badgeReached") : t("clientChallenges.badgeFinished")}
              </li>
            ))}
          </ul>
        </CardBody></Card>
      )}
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
