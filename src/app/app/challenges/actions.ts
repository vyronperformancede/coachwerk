"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import { balanceTeams, CHALLENGE_METRICS, LEADERBOARD_MODES, MAX_TEAMS, TEAM_COLORS, TEAM_MODES, TEAM_SCORINGS, riskyTerms } from "@/lib/challenges";

const uuid = z.string().uuid();
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function createChallengeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("clients.manage");
  const parsed = z.object({
    title: z.string().trim().min(1).max(120), description: z.string().trim().max(2000).optional(),
    metric: z.enum(CHALLENGE_METRICS), custom_unit: z.string().trim().max(30).optional(),
    target: z.union([z.literal(""), z.coerce.number().positive().max(99_999_999)]).optional(),
    starts_on: iso, ends_on: iso, groupId: uuid.optional().or(z.literal("")), leaderboard: z.enum(LEADERBOARD_MODES),
    team_mode: z.enum(TEAM_MODES).default("off"), team_scoring: z.enum(TEAM_SCORINGS).default("avg"), team_names: z.string().max(1000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const d = parsed.data;
  if (d.ends_on < d.starts_on) return { error: "challenges.errors.period" };
  if (d.metric === "custom" && !d.custom_unit) return { error: "challenges.errors.unit" };
  // §11: keine Wettbewerbe um Gewichtsverlust, Kalorienrestriktion, Medikamente o. Ä.
  const teamNames = d.team_mode === "off" ? [] : parseTeamNames(d.team_names);
  if (teamNames === null) return { error: "challengeTeams.errors.teamName", fieldErrors: { team_names: "challengeTeams.errors.teamName" } };
  const risky = riskyTerms(d.title, d.description, d.metric === "custom" ? d.custom_unit : null, ...teamNames);
  if (risky.length) return { error: "challenges.errors.risky", fieldErrors: { title: "challenges.errors.risky" } };
  const id = crypto.randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.from("challenges").insert({
    id, organization_id: membership.organizationId, title: d.title, description: d.description || null, metric: d.metric,
    custom_unit: d.metric === "custom" ? d.custom_unit! : null, target: typeof d.target === "number" ? d.target : null,
    starts_on: d.starts_on, ends_on: d.ends_on, group_id: d.groupId || null, leaderboard: d.leaderboard, created_by: user.id,
    team_mode: d.team_mode, team_scoring: d.team_scoring,
  });
  if (error) return { error: error.code === "23514" ? "challenges.errors.period" : "errors.forbidden" };
  if (teamNames.length) {
    await supabase.from("challenge_teams").insert(teamNames.map((name, i) => ({
      challenge_id: id, organization_id: membership.organizationId, name, color: TEAM_COLORS[i % TEAM_COLORS.length],
    })));
  }
  revalidatePath("/app/challenges");
  redirect(`/app/challenges/${id}`);
}

export async function setChallengeStatusAction(form: FormData) {
  await requirePermission("clients.manage");
  const parsed = z.object({ id: uuid, status: z.enum(["draft", "active", "ended"]) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase.from("challenges").update({ status: parsed.data.status }).eq("id", parsed.data.id);
  revalidatePath(`/app/challenges/${parsed.data.id}`);
  revalidatePath("/app/challenges");
}

/** Teamnamen aus dem Textfeld: eine Zeile pro Team, Duplikate entfernt. null = ungültig. */
function parseTeamNames(raw: string | undefined): string[] | null {
  const names = [...new Set((raw ?? "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean))];
  if (names.length > MAX_TEAMS || names.some((n) => n.length > 40)) return null;
  return names;
}

export async function updateChallengeSettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("clients.manage");
  const parsed = z.object({ id: uuid, leaderboard: z.enum(LEADERBOARD_MODES), team_mode: z.enum(TEAM_MODES), team_scoring: z.enum(TEAM_SCORINGS) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const { id, ...patch } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("challenges").update(patch).eq("id", id);
  if (error) return { error: "errors.forbidden" };
  revalidatePath(`/app/challenges/${id}`);
  return { ok: true, message: "challengeTeams.settingsSaved" };
}

export async function addTeamAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("clients.manage");
  const parsed = z.object({ id: uuid, name: z.string().trim().min(1).max(40), color: z.enum(TEAM_COLORS) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "challengeTeams.errors.teamName" };
  if (riskyTerms(parsed.data.name).length) return { error: "challenges.errors.risky" };
  const supabase = await createClient();
  const { error } = await supabase.from("challenge_teams").insert({
    challenge_id: parsed.data.id, organization_id: membership.organizationId, name: parsed.data.name, color: parsed.data.color,
  });
  if (error) return { error: error.message.includes("too_many_teams") ? "challengeTeams.errors.tooManyTeams" : error.code === "23505" ? "challengeTeams.errors.teamName" : "errors.forbidden" };
  revalidatePath(`/app/challenges/${parsed.data.id}`);
  return { ok: true };
}

export async function deleteTeamAction(form: FormData) {
  await requirePermission("clients.manage");
  const parsed = z.object({ id: uuid, teamId: uuid }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase.from("challenge_teams").delete().eq("id", parsed.data.teamId).eq("challenge_id", parsed.data.id);
  revalidatePath(`/app/challenges/${parsed.data.id}`);
}

export async function assignTeamAction(form: FormData) {
  await requirePermission("clients.manage");
  const parsed = z.object({ id: uuid, clientId: uuid, teamId: uuid.or(z.literal("")) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase.from("challenge_participants").update({ team_id: parsed.data.teamId || null })
    .eq("challenge_id", parsed.data.id).eq("client_id", parsed.data.clientId);
  revalidatePath(`/app/challenges/${parsed.data.id}`);
}

export async function balanceTeamsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("clients.manage");
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const [{ data: teams }, { data: members }] = await Promise.all([
    supabase.from("challenge_teams").select("id").eq("challenge_id", id.data).order("created_at"),
    supabase.from("challenge_participants").select("client_id, team_id").eq("challenge_id", id.data).order("joined_at"),
  ]);
  const plan = balanceTeams((teams ?? []).map((t) => t.id), (members ?? []).map((m) => ({ clientId: m.client_id, teamId: m.team_id })));
  for (const [clientId, teamId] of plan) {
    await supabase.from("challenge_participants").update({ team_id: teamId }).eq("challenge_id", id.data).eq("client_id", clientId);
  }
  revalidatePath(`/app/challenges/${id.data}`);
  return { ok: true, message: "challengeTeams.balanced", data: { count: String(plan.size) } };
}

export async function deleteChallengeAction(form: FormData) {
  await requirePermission("clients.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("challenges").delete().eq("id", id);
  revalidatePath("/app/challenges");
  redirect("/app/challenges");
}
