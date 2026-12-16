import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { LEADERBOARD_MODES, MAX_TEAMS, metricDecimals, teamValueDecimals, progressPct, TEAM_COLORS, TEAM_MODES, TEAM_SCORINGS } from "@/lib/challenges";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input, Select } from "@/components/ui/form";
import { Board } from "@/components/challenges/boards";
import { LiveRefresh } from "@/components/challenges/live-refresh";
import { teamDot } from "@/components/challenges/team-colors";
import {
  addTeamAction, assignTeamAction, balanceTeamsAction, deleteChallengeAction, deleteTeamAction, setChallengeStatusAction, updateChallengeSettingsAction,
} from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("challenge");

const TONE = { draft: "neutral", active: "gold", ended: "info" } as const;
const selectCls = "h-11 rounded-lg border border-line bg-bg-2 px-3 text-sm";

export default async function ChallengeDetailPage({ params }: PageProps<"/app/challenges/[id]">) {
  const { id } = await params;
  const { permissions } = await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: c } = await supabase.from("challenges")
    .select("id, title, description, metric, custom_unit, target, starts_on, ends_on, status, leaderboard, team_mode, team_scoring, client_groups(name)")
    .eq("id", id).maybeSingle();
  if (!c) notFound();
  const teamsOn = c.team_mode !== "off";
  const [{ data: board }, { data: teamBoard }, { data: teams }] = await Promise.all([
    supabase.rpc("challenge_leaderboard", { p_challenge: id }),
    teamsOn ? supabase.rpc("challenge_team_board", { p_challenge: id }) : Promise.resolve({ data: [] as never[] }),
    supabase.from("challenge_teams").select("id, name, color").eq("challenge_id", id).order("created_at"),
  ]);
  const ids = (board ?? []).map((r) => r.client_id).filter((x): x is string => Boolean(x));
  const { data: names } = ids.length ? await supabase.from("clients").select("id, first_name, last_name").in("id", ids) : { data: [] };
  const nameOf = new Map((names ?? []).map((n) => [n.id, `${n.first_name} ${n.last_name}`]));
  const teamOf = new Map((teams ?? []).map((x) => [x.id, x]));
  const canManage = permissions.has("clients.manage");
  const unit = c.metric === "custom" ? c.custom_unit : t(`challenges.units.${c.metric}` as MessageKey);
  const dec = metricDecimals(c.metric);
  const fmt = (v: number, d = dec) => `${formatNumber(v, locale, d)} ${unit ?? ""}`.trim();
  const group = (c.client_groups as unknown as { name: string } | null)?.name;
  const next = c.status === "draft" ? "active" : c.status === "active" ? "ended" : null;
  const target = c.target ? Number(c.target) : null;
  const unassigned = (board ?? []).filter((r) => !r.team_id).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/challenges" className="text-sm text-fg-2 hover:text-gold">← {t("challenges.title")}</Link>
      <PageHeader title={c.title} description={c.description ?? undefined}
        actions={<span className="flex items-center gap-2">
          {c.status === "active" && <LiveRefresh label={t("challengeTeams.live")} hint={t("challengeTeams.liveHint")} />}
          <Badge tone={TONE[c.status as keyof typeof TONE] ?? "neutral"}>{t(`challenges.status.${c.status}` as MessageKey)}</Badge>
        </span>} />
      <Card><CardBody className="grid gap-2 text-sm sm:grid-cols-2">
        <span><span className="text-fg-3">{t("challenges.metric")}: </span>{t(`challenges.metrics.${c.metric}` as MessageKey)}{c.metric === "custom" ? ` (${c.custom_unit})` : ""}</span>
        <span><span className="text-fg-3">{t("challenges.period")}: </span>{formatDate(c.starts_on, locale)} – {formatDate(c.ends_on, locale)}</span>
        <span><span className="text-fg-3">{t("challenges.audience")}: </span>{group ?? t("challenges.allClients")}</span>
        <span><span className="text-fg-3">{t("challenges.target")}: </span>{target ? fmt(target, 0) : "–"}</span>
        <span><span className="text-fg-3">{t("challengeTeams.teamMode")}: </span>{t(`challengeTeams.teamModes.${c.team_mode}` as MessageKey)}</span>
      </CardBody></Card>

      {canManage && (
        <Card><CardBody className="flex flex-wrap items-end gap-3">
          {next && (
            <form action={setChallengeStatusAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value={next} />
              <Button type="submit">{t(next === "active" ? "challenges.start" : "challenges.end")}</Button></form>
          )}
          <form action={deleteChallengeAction}><input type="hidden" name="id" value={c.id} />
            <Button type="submit" variant="ghost">{t("common.delete")}</Button></form>
        </CardBody></Card>
      )}

      {teamsOn && (
        <Card>
          <CardHeader title={t("challengeTeams.teamBoard")} description={t(`challengeTeams.teamBoardHint.${c.team_scoring}` as MessageKey)} />
          <CardBody>
            {!teamBoard?.length ? <EmptyState title={t("challengeTeams.noTeams")} /> : (
              <Board testId="team-board" rows={teamBoard.map((r) => ({
                key: r.team_id, rank: r.rank, teamColor: r.color, teamName: r.name,
                name: <>{r.name} <span className="text-xs font-normal text-fg-3">· {t("challengeTeams.members", { count: r.members })}</span></>,
                value: fmt(Number(r.value), teamValueDecimals(c.metric, c.team_scoring, Number(r.value))),
                pct: progressPct(Number(r.value), c.team_scoring === "avg" ? target : null),
              }))} />
            )}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title={t("challenges.ranking")} description={t("challenges.rankingStaffHint")} />
        <CardBody>
          {!board?.length ? <EmptyState title={t("challenges.noParticipants")} /> : (
            <Board testId="staff-board" rows={board.map((r, i) => {
              const team = r.team_id ? teamOf.get(r.team_id) : null;
              return {
                key: r.client_id ?? String(i), rank: r.rank, pct: progressPct(Number(r.value), target),
                teamColor: teamsOn ? team?.color ?? null : undefined, teamName: team?.name,
                name: r.client_id ? <>
                  <Link href={`/app/kunden/${r.client_id}`} className="hover:text-gold">{nameOf.get(r.client_id) ?? r.label}</Link>
                  <span className="ml-2 text-xs text-fg-3">({r.label})</span>
                  {r.hidden && <span className="ml-2 text-xs text-fg-3">· {t("challengeTeams.hiddenBadge")}</span>}
                </> : r.label,
                value: fmt(Number(r.value)),
                extra: teamsOn && canManage && r.client_id ? (
                  <form action={assignTeamAction} className="flex items-center gap-1">
                    <input type="hidden" name="id" value={c.id} /><input type="hidden" name="clientId" value={r.client_id} />
                    <select name="teamId" defaultValue={r.team_id ?? ""} aria-label={t("challengeTeams.moveTo")} className={`${selectCls} h-9 max-w-36 font-normal`}>
                      <option value="">{t("challengeTeams.noTeam")}</option>
                      {(teams ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </select>
                    <Button type="submit" size="sm" variant="ghost">{t("common.save")}</Button>
                  </form>
                ) : null,
              };
            })} />
          )}
        </CardBody>
      </Card>

      {canManage && teamsOn && (
        <Card>
          <CardHeader title={t("challengeTeams.teams")} description={t("challengeTeams.teamsHint")} />
          <CardBody className="space-y-4">
            {!teams?.length ? <p className="text-sm text-fg-3">{t("challengeTeams.noTeams")}</p> : (
              <ul className="divide-y divide-line text-sm" data-testid="team-list">
                {teams.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="flex items-center gap-2"><span className={`size-3 rounded-full ${teamDot(x.color)}`} aria-hidden />{x.name}</span>
                    <form action={deleteTeamAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="teamId" value={x.id} />
                      <Button type="submit" size="sm" variant="ghost">{t("challengeTeams.deleteTeam")}</Button></form>
                  </li>
                ))}
              </ul>
            )}
            {(teams?.length ?? 0) < MAX_TEAMS && (
              <ActionForm action={addTeamAction} submitLabel={t("challengeTeams.addTeam")} hidden={{ id: c.id }} variant="secondary" resetOnSuccess>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("challengeTeams.teamName")}>{(p) => <Input {...p} name="name" required maxLength={40} />}</Field>
                  <Field label={t("challengeTeams.teamColor")}>{(p) => (
                    <Select {...p} name="color" defaultValue={TEAM_COLORS[(teams?.length ?? 0) % TEAM_COLORS.length]}>
                      {TEAM_COLORS.map((col) => <option key={col} value={col}>{t(`challengeTeams.colors.${col}` as MessageKey)}</option>)}
                    </Select>
                  )}</Field>
                </div>
              </ActionForm>
            )}
            {!!teams?.length && unassigned > 0 && (
              <ActionForm action={balanceTeamsAction} submitLabel={t("challengeTeams.balance")} hidden={{ id: c.id }} variant="secondary" />
            )}
          </CardBody>
        </Card>
      )}

      {canManage && (
        <Card>
          <CardHeader title={t("challengeTeams.settings")} />
          <CardBody>
            <ActionForm action={updateChallengeSettingsAction} submitLabel={t("common.save")} hidden={{ id: c.id }} variant="secondary">
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={t("challenges.leaderboard")} hint={t("challenges.leaderboardHint")}>{(p) => (
                  <Select {...p} name="leaderboard" defaultValue={c.leaderboard}>
                    {LEADERBOARD_MODES.map((m) => <option key={m} value={m}>{t(`challenges.leaderboardModes.${m}` as MessageKey)}</option>)}
                  </Select>
                )}</Field>
                <Field label={t("challengeTeams.teamMode")}>{(p) => (
                  <Select {...p} name="team_mode" defaultValue={c.team_mode}>
                    {TEAM_MODES.map((m) => <option key={m} value={m}>{t(`challengeTeams.teamModes.${m}` as MessageKey)}</option>)}
                  </Select>
                )}</Field>
                <Field label={t("challengeTeams.teamScoring")}>{(p) => (
                  <Select {...p} name="team_scoring" defaultValue={c.team_scoring}>
                    {TEAM_SCORINGS.map((m) => <option key={m} value={m}>{t(`challengeTeams.teamScorings.${m}` as MessageKey)}</option>)}
                  </Select>
                )}</Field>
              </div>
            </ActionForm>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
