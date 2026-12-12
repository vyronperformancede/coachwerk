import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { LEADERBOARD_MODES, progressPct } from "@/lib/challenges";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { deleteChallengeAction, setChallengeStatusAction, setLeaderboardAction } from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("challenge");

const TONE = { draft: "neutral", active: "gold", ended: "info" } as const;

export default async function ChallengeDetailPage({ params }: PageProps<"/app/challenges/[id]">) {
  const { id } = await params;
  const { permissions } = await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: c } = await supabase.from("challenges").select("id, title, description, metric, custom_unit, target, starts_on, ends_on, status, leaderboard, client_groups(name)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const { data: board } = await supabase.rpc("challenge_leaderboard", { p_challenge: id });
  const ids = (board ?? []).map((r) => r.client_id).filter((x): x is string => Boolean(x));
  const { data: names } = ids.length ? await supabase.from("clients").select("id, first_name, last_name").in("id", ids) : { data: [] };
  const nameOf = new Map((names ?? []).map((n) => [n.id, `${n.first_name} ${n.last_name}`]));
  const canManage = permissions.has("clients.manage");
  const unit = c.metric === "custom" ? c.custom_unit : t(`challenges.units.${c.metric}` as MessageKey);
  const group = (c.client_groups as unknown as { name: string } | null)?.name;
  const next = c.status === "draft" ? "active" : c.status === "active" ? "ended" : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/challenges" className="text-sm text-fg-2 hover:text-gold">← {t("challenges.title")}</Link>
      <PageHeader title={c.title} description={c.description ?? undefined}
        actions={<Badge tone={TONE[c.status as keyof typeof TONE] ?? "neutral"}>{t(`challenges.status.${c.status}` as MessageKey)}</Badge>} />
      <Card><CardBody className="grid gap-2 text-sm sm:grid-cols-2">
        <span><span className="text-fg-3">{t("challenges.metric")}: </span>{t(`challenges.metrics.${c.metric}` as MessageKey)}{c.metric === "custom" ? ` (${c.custom_unit})` : ""}</span>
        <span><span className="text-fg-3">{t("challenges.period")}: </span>{formatDate(c.starts_on, locale)} – {formatDate(c.ends_on, locale)}</span>
        <span><span className="text-fg-3">{t("challenges.audience")}: </span>{group ?? t("challenges.allClients")}</span>
        <span><span className="text-fg-3">{t("challenges.target")}: </span>{c.target ? `${formatNumber(Number(c.target), locale, 0)} ${unit}` : "–"}</span>
      </CardBody></Card>

      {canManage && (
        <Card><CardBody className="flex flex-wrap items-end gap-3">
          {next && (
            <form action={setChallengeStatusAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value={next} />
              <Button type="submit">{t(next === "active" ? "challenges.start" : "challenges.end")}</Button></form>
          )}
          <form action={setLeaderboardAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={c.id} />
            <label className="text-sm text-fg-2">{t("challenges.leaderboard")}
              <select name="leaderboard" defaultValue={c.leaderboard} className="ml-2 h-11 rounded-lg border border-line bg-bg-2 px-3 text-sm">
                {LEADERBOARD_MODES.map((m) => <option key={m} value={m}>{t(`challenges.leaderboardModes.${m}` as MessageKey)}</option>)}
              </select>
            </label>
            <Button type="submit" variant="secondary">{t("common.save")}</Button>
          </form>
          <form action={deleteChallengeAction}><input type="hidden" name="id" value={c.id} />
            <Button type="submit" variant="ghost">{t("common.delete")}</Button></form>
        </CardBody></Card>
      )}

      <Card>
        <CardHeader title={t("challenges.ranking")} description={t("challenges.rankingStaffHint")} />
        <CardBody>
          {!board?.length ? <EmptyState title={t("challenges.noParticipants")} /> : (
            <ol className="divide-y divide-line">
              {board.map((r, i) => {
                const pct = progressPct(Number(r.value), c.target ? Number(c.target) : null);
                return (
                  <li key={r.client_id ?? i} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span><span className="mr-2 inline-block w-8 text-fg-3">#{r.rank}</span>
                      {r.client_id ? <><Link href={`/app/kunden/${r.client_id}`} className="hover:text-gold">{nameOf.get(r.client_id) ?? r.label}</Link>
                        <span className="ml-2 text-xs text-fg-3">({r.label})</span></> : r.label}</span>
                    <span className="text-fg-2">{formatNumber(Number(r.value), locale, 0)} {unit}{pct !== null ? ` · ${pct} %` : ""}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
