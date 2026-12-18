"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { CONTRACT_METRICS } from "@/lib/goal-contract";

type Result = { ok: true } | { ok: false; error: string };
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const schema = z.object({
  id: z.string().uuid(), clientId: z.string().uuid(),
  title: z.string().trim().min(1).max(120), goal: z.string().trim().min(1).max(1000),
  startDate: date, endDate: date.nullable(),
  milestones: z.array(z.object({
    label: z.string().trim().min(1).max(80), metric_key: z.enum(CONTRACT_METRICS),
    start: z.number().min(0).max(500), target: z.number().min(0).max(500), due: date.nullable(),
  }).refine((m) => m.start !== m.target)).min(1).max(6),
}).refine((c) => !c.endDate || c.endDate > c.startDate);

/** N13: Zielvertrag anlegen; der Coach unterschreibt mit dem Anlegen. */
export async function createGoalContractAction(payload: unknown): Promise<Result> {
  const { membership, user } = await requirePermission("progress.view");
  const p = schema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: me } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const { error } = await supabase.from("goal_contracts").insert({
    id: p.data.id, organization_id: membership.organizationId, client_id: p.data.clientId, title: p.data.title, goal: p.data.goal,
    start_date: p.data.startDate, end_date: p.data.endDate, milestones: p.data.milestones, coach_signed_by: user.id,
    coach_signed_name: me?.full_name?.slice(0, 120) ?? null,
  });
  if (error) return { ok: false, error: error.code === "23505" ? "smart.contract.errors.exists" : "errors.generic" };
  await supabase.rpc("log_event", { p_org: membership.organizationId, p_action: "goal_contract.created", p_entity_type: "client", p_entity_id: p.data.clientId });
  revalidatePath(`/app/kunden/${p.data.clientId}`);
  revalidatePath(`/app/kunden/${p.data.clientId}/zielvertrag`);
  return { ok: true };
}

const statusSchema = z.object({ id: z.string().uuid(), clientId: z.string().uuid(), status: z.enum(["completed", "cancelled"]) });

export async function setGoalContractStatusAction(payload: unknown): Promise<Result> {
  await requirePermission("progress.view");
  const p = statusSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("goal_contracts").update({ status: p.data.status }).eq("id", p.data.id).eq("client_id", p.data.clientId).eq("status", "active");
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath(`/app/kunden/${p.data.clientId}/zielvertrag`);
  return { ok: true };
}
