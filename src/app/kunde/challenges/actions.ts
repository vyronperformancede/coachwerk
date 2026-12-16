"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import type { TablesInsert } from "@/lib/supabase/database.types";

const uuid = z.string().uuid();

/** Teilnahme ist freiwillig; Anzeigename (Alias) frei wählbar, Klarname wird nie automatisch gezeigt. */
export async function joinChallengeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId, membership } = await requireClient();
  const parsed = z.object({ id: uuid, alias: z.string().trim().min(2).max(40), teamId: uuid.optional().or(z.literal("")) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "clientChallenges.errors.alias" };
  const supabase = await createClient();
  const { data: c } = await supabase.from("challenges").select("team_mode").eq("id", parsed.data.id).maybeSingle();
  if (!c) return { error: "errors.forbidden" };
  const row: TablesInsert<"challenge_participants"> = {
    challenge_id: parsed.data.id, client_id: clientId, organization_id: membership.organizationId, alias: parsed.data.alias,
    show_name: form.get("show_name") === "on", hidden: form.get("hidden") === "on",
  };
  // Team nur selbst wählbar, wenn der Coach das so eingestellt hat (sonst teilt das Team zu)
  if (c.team_mode === "choose") {
    const { count } = await supabase.from("challenge_teams").select("id", { count: "exact", head: true }).eq("challenge_id", parsed.data.id);
    if (count && !parsed.data.teamId) return { error: "challengeTeams.client.needTeam" };
    row.team_id = parsed.data.teamId || null;
  }
  const { error } = await supabase.from("challenge_participants").upsert(row);
  if (error) return { error: error.message.includes("not_active") ? "clientChallenges.errors.notActive" : "errors.forbidden" };
  revalidatePath(`/kunde/challenges/${parsed.data.id}`);
  revalidatePath("/kunde/challenges");
  return { ok: true, message: "clientChallenges.saved" };
}

export async function leaveChallengeAction(form: FormData) {
  const { clientId } = await requireClient();
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("challenge_entries").delete().eq("challenge_id", id).eq("client_id", clientId);
  await supabase.from("challenge_participants").delete().eq("challenge_id", id).eq("client_id", clientId);
  revalidatePath(`/kunde/challenges/${id}`);
  revalidatePath("/kunde/challenges");
}

export async function addEntryAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId, membership } = await requireClient();
  const parsed = z.object({ id: uuid, entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), value: z.coerce.number().positive().max(100000) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("challenge_entries").upsert({
    challenge_id: parsed.data.id, client_id: clientId, organization_id: membership.organizationId, entry_date: parsed.data.entry_date, value: parsed.data.value,
  }, { onConflict: "challenge_id,client_id,entry_date" });
  if (error) return { error: error.message.includes("outside_period") ? "clientChallenges.errors.period" : "errors.forbidden" };
  revalidatePath(`/kunde/challenges/${parsed.data.id}`);
  return { ok: true, message: "clientChallenges.entrySaved" };
}

export async function deleteEntryAction(form: FormData) {
  const { clientId } = await requireClient();
  const id = uuid.parse(form.get("id")), challengeId = uuid.parse(form.get("challengeId"));
  const supabase = await createClient();
  await supabase.from("challenge_entries").delete().eq("id", id).eq("client_id", clientId);
  revalidatePath(`/kunde/challenges/${challengeId}`);
}
