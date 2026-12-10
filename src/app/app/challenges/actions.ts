"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import { CHALLENGE_METRICS, LEADERBOARD_MODES, riskyTerms } from "@/lib/challenges";

const uuid = z.string().uuid();
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function createChallengeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("clients.manage");
  const parsed = z.object({
    title: z.string().trim().min(1).max(120), description: z.string().trim().max(2000).optional(),
    metric: z.enum(CHALLENGE_METRICS), custom_unit: z.string().trim().max(30).optional(),
    target: z.union([z.literal(""), z.coerce.number().positive().max(99_999_999)]).optional(),
    starts_on: iso, ends_on: iso, groupId: uuid.optional().or(z.literal("")), leaderboard: z.enum(LEADERBOARD_MODES),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const d = parsed.data;
  if (d.ends_on < d.starts_on) return { error: "challenges.errors.period" };
  if (d.metric === "custom" && !d.custom_unit) return { error: "challenges.errors.unit" };
  // §11: keine Wettbewerbe um Gewichtsverlust, Kalorienrestriktion, Medikamente o. Ä.
  const risky = riskyTerms(d.title, d.description, d.metric === "custom" ? d.custom_unit : null);
  if (risky.length) return { error: "challenges.errors.risky", fieldErrors: { title: "challenges.errors.risky" } };
  const id = crypto.randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.from("challenges").insert({
    id, organization_id: membership.organizationId, title: d.title, description: d.description || null, metric: d.metric,
    custom_unit: d.metric === "custom" ? d.custom_unit! : null, target: typeof d.target === "number" ? d.target : null,
    starts_on: d.starts_on, ends_on: d.ends_on, group_id: d.groupId || null, leaderboard: d.leaderboard, created_by: user.id,
  });
  if (error) return { error: error.code === "23514" ? "challenges.errors.period" : "errors.forbidden" };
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

export async function setLeaderboardAction(form: FormData) {
  await requirePermission("clients.manage");
  const parsed = z.object({ id: uuid, leaderboard: z.enum(LEADERBOARD_MODES) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase.from("challenges").update({ leaderboard: parsed.data.leaderboard }).eq("id", parsed.data.id);
  revalidatePath(`/app/challenges/${parsed.data.id}`);
}

export async function deleteChallengeAction(form: FormData) {
  await requirePermission("clients.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("challenges").delete().eq("id", id);
  revalidatePath("/app/challenges");
  redirect("/app/challenges");
}
