"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import { PROGRESSION_METHODS } from "@/lib/training/analytics";

const uuid = z.string().uuid();
const optNum = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? null : Number(String(v).replace(",", "."))), z.number().min(min).max(max).nullable());

const ruleSchema = z.object({
  clientId: uuid,
  method: z.enum(PROGRESSION_METHODS),
  increment_kg: z.coerce.number().gt(0).max(20),
  rep_step: z.coerce.number().int().min(1).max(5),
  plateau_sessions: z.coerce.number().int().min(2).max(12),
  deload_percent: z.coerce.number().int().min(5).max(40),
  scope: z.enum(["client", "org"]),
});

export async function saveProgressionRuleAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("training.manage");
  const parsed = ruleSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const r = parsed.data;
  const supabase = await createClient();
  const clientId = r.scope === "client" ? r.clientId : null;
  let q = supabase.from("progression_rules").select("id").eq("organization_id", membership.organizationId);
  q = clientId ? q.eq("client_id", clientId) : q.is("client_id", null);
  const { data: existing } = await q.maybeSingle();
  const values = {
    method: r.method, increment_kg: r.increment_kg, rep_step: r.rep_step, plateau_sessions: r.plateau_sessions,
    deload_percent: r.deload_percent, updated_by: user.id,
  };
  const { error } = existing
    ? await supabase.from("progression_rules").update(values).eq("id", existing.id)
    : await supabase.from("progression_rules").insert({ ...values, organization_id: membership.organizationId, client_id: clientId });
  if (error) return { error: "errors.forbidden" };
  revalidatePath(`/app/kunden/${r.clientId}/training-analyse`);
  return { ok: true, message: "autoreg.ruleSaved" };
}

export async function resetClientRuleAction(form: FormData) {
  const { membership } = await requirePermission("training.manage");
  const clientId = uuid.parse(form.get("clientId"));
  const supabase = await createClient();
  await supabase.from("progression_rules").delete().eq("organization_id", membership.organizationId).eq("client_id", clientId);
  revalidatePath(`/app/kunden/${clientId}/training-analyse`);
}

const decisionSchema = z.object({
  clientId: uuid,
  workoutExerciseId: uuid,
  decision: z.enum(["applied", "rejected"]),
  kind: z.enum(["increase_weight", "increase_reps", "decrease_weight", "deload", "manual"]),
  method: z.enum(PROGRESSION_METHODS),
  reason: z.string().max(60),
  weight: optNum(0, 1999),
  reps_min: optNum(0, 200),
  reps_max: optNum(0, 200),
  note: z.string().trim().max(1000).optional(),
});

function dbError(message?: string) {
  if (!message) return "errors.generic";
  if (message.includes("increase_too_large")) return "autoreg.errors.tooLarge";
  if (message.includes("program_not_individual")) return "autoreg.errors.notIndividual";
  if (message.includes("draft_mismatch")) return "autoreg.errors.draftMismatch";
  if (message.includes("invalid_reps")) return "autoreg.errors.invalidReps";
  if (message.includes("forbidden")) return "errors.forbidden";
  return "errors.generic";
}

/** Coach gibt einen Vorschlag frei (Änderung im Planentwurf) oder lehnt ihn ab. Beides wird protokolliert. */
export async function decideAdjustmentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("training.manage");
  const parsed = decisionSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_training_adjustment", {
    p_workout_exercise: d.workoutExerciseId, p_decision: d.decision, p_kind: d.kind, p_method: d.method, p_reason: d.reason,
    p_weight: d.decision === "applied" ? (d.weight ?? undefined) : undefined,
    p_reps_min: d.decision === "applied" ? (d.reps_min ?? undefined) : undefined,
    p_reps_max: d.decision === "applied" ? (d.reps_max ?? undefined) : undefined,
    p_note: d.note || undefined,
  });
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/app/kunden/${d.clientId}/training-analyse`);
  return { ok: true, message: d.decision === "applied" ? "autoreg.applied" : "autoreg.rejected" };
}
