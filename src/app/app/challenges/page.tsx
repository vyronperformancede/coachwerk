import Link from "next/link";
import { Trophy } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { addDaysIso, CHALLENGE_METRICS, CHALLENGE_PRESETS, LEADERBOARD_MODES, presetById, TEAM_MODES, TEAM_SCORINGS } from "@/lib/challenges";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { createChallengeAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("challenges");

const STATUS_TONE = { draft: "neutral", active: "gold", ended: "info" } as const;

export default async function ChallengesPage({ searchParams }: PageProps<"/app/challenges">) {
  const sp = await searchParams;
  const preset = presetById(typeof sp.preset === "string" ? sp.preset : null);
  const { membership, permissions } = await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const canManage = permissions.has("clients.manage");
  const [{ data: rows }, { data: groups }] = await Promise.all([
    supabase.from("challenges").select("id, title, metric, custom_unit, starts_on, ends_on, status, team_mode, client_groups(name), challenge_participants(count), challenge_teams(count)")
      .eq("organization_id", membership.organizationId).order("starts_on", { ascending: false }).limit(200),
    supabase.from("client_groups").select("id, name").eq("organization_id", membership.organizationId).order("name"),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const pt = (k: "title" | "description") => (preset ? t(`challengeTeams.presetList.${preset.id}.${k}` as MessageKey) : "");
  return (
    <div className="space-y-6">
      <PageHeader title={t("challenges.title")} description={t("challenges.subtitle")} />
      <Card>
        {!rows?.length ? <CardBody><EmptyState icon={<Trophy className="size-6" aria-hidden />} title={t("challenges.empty")} /></CardBody> : (
          <ul className="divide-y divide-line">
            {rows.map((c) => {
              const count = (c.challenge_participants as unknown as { count: number }[])?.[0]?.count ?? 0;
              const group = (c.client_groups as unknown as { name: string } | null)?.name;
              return (
                <li key={c.id}><Link href={`/app/challenges/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-surface-2">
                  <span className="min-w-0">
                    <span className="block font-medium">{c.title}</span>
                    <span className="text-sm text-fg-3">{t(`challenges.metrics.${c.metric}` as MessageKey)} · {formatDate(c.starts_on, locale)} – {formatDate(c.ends_on, locale)} · {group ?? t("challenges.allClients")} · {t("challenges.participants", { count })}</span>
                  </span>
                  <span className="flex gap-2">{c.team_mode !== "off" && <Badge tone="neutral">{t("challengeTeams.teams")} · {(c.challenge_teams as unknown as { count: number }[])?.[0]?.count ?? 0}</Badge>}
                  <Badge tone={STATUS_TONE[c.status as keyof typeof STATUS_TONE] ?? "neutral"}>{t(`challenges.status.${c.status}` as MessageKey)}</Badge></span>
                </Link></li>
              );
            })}
          </ul>
        )}
      </Card>
      {canManage && (
        <Card id="neu">
          <CardHeader title={t("challenges.new")} description={t("challenges.newHint")} />
          <CardBody className="space-y-4">
            <div>
              <p className="text-sm font-medium">{t("challengeTeams.presets")}</p>
              <p className="mb-2 text-xs text-fg-3">{t("challengeTeams.presetsHint")}</p>
              <div className="flex flex-wrap gap-2" data-testid="challenge-presets">
                {CHALLENGE_PRESETS.map((p) => (
                  <Link key={p.id} href={`/app/challenges?preset=${p.id}#neu`} scroll={false}
                    className={`rounded-full border px-3 py-1.5 text-sm hover:border-gold ${preset?.id === p.id ? "border-gold text-gold" : "border-line text-fg-2"}`}>
                    {t(`challengeTeams.presetList.${p.id}.title` as MessageKey)}
                  </Link>
                ))}
              </div>
            </div>
            <ActionForm key={preset?.id ?? "blank"} action={createChallengeAction} submitLabel={t("challenges.create")}>
              <Field label={t("challenges.fieldTitle")}>{(p) => <Input {...p} name="title" required maxLength={120} defaultValue={pt("title")} />}</Field>
              <Field label={t("challenges.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" maxLength={2000} defaultValue={pt("description")} />}</Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("challenges.metric")} hint={t("challenges.metricHint")}>{(p) => (
                  <Select {...p} name="metric" defaultValue={preset?.metric ?? "workouts"}>
                    {CHALLENGE_METRICS.map((m) => <option key={m} value={m}>{t(`challenges.metrics.${m}` as MessageKey)}</option>)}
                  </Select>
                )}</Field>
                <Field label={t("challenges.customUnit")} optionalLabel={t("challenges.onlyCustom")}>{(p) => <Input {...p} name="custom_unit" maxLength={30} placeholder={t("challenges.customUnitPlaceholder")} />}</Field>
                <Field label={t("challenges.startsOn")}>{(p) => <Input {...p} type="date" name="starts_on" required defaultValue={today} />}</Field>
                <Field label={t("challenges.endsOn")}>{(p) => <Input {...p} type="date" name="ends_on" required defaultValue={preset ? addDaysIso(today, preset.days - 1) : undefined} />}</Field>
                <Field label={t("challenges.target")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="number" name="target" min={1} step="any" defaultValue={preset?.target} />}</Field>
                <Field label={t("challenges.audience")}>{(p) => (
                  <Select {...p} name="groupId" defaultValue="">
                    <option value="">{t("challenges.allClients")}</option>
                    {(groups ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </Select>
                )}</Field>
                <Field label={t("challenges.leaderboard")} hint={t("challenges.leaderboardHint")}>{(p) => (
                  <Select {...p} name="leaderboard" defaultValue="anonymous">
                    {LEADERBOARD_MODES.map((m) => <option key={m} value={m}>{t(`challenges.leaderboardModes.${m}` as MessageKey)}</option>)}
                  </Select>
                )}</Field>
                <Field label={t("challengeTeams.teamMode")} hint={t("challengeTeams.teamModeHint")}>{(p) => (
                  <Select {...p} name="team_mode" defaultValue={preset?.teamMode ?? "off"}>
                    {TEAM_MODES.map((m) => <option key={m} value={m}>{t(`challengeTeams.teamModes.${m}` as MessageKey)}</option>)}
                  </Select>
                )}</Field>
                <Field label={t("challengeTeams.teamScoring")}>{(p) => (
                  <Select {...p} name="team_scoring" defaultValue="avg">
                    {TEAM_SCORINGS.map((m) => <option key={m} value={m}>{t(`challengeTeams.teamScorings.${m}` as MessageKey)}</option>)}
                  </Select>
                )}</Field>
              </div>
              <Field label={t("challengeTeams.teamNames")} hint={t("challengeTeams.teamNamesHint")} optionalLabel={t("common.optional")}>{(p) => (
                <Textarea {...p} name="team_names" rows={3} maxLength={1000} placeholder={t("challengeTeams.teamNamesPlaceholder")}
                  defaultValue={preset && preset.teamMode !== "off" ? t("challengeTeams.defaultTeams") : undefined} />
              )}</Field>
              <p className="text-xs text-fg-3">{t("challenges.safetyNote")}</p>
            </ActionForm>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
