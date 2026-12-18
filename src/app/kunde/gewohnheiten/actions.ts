"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";

type Result = { ok: true } | { ok: false; error: string };
const schema = z.object({
  habitId: z.string().uuid(),
  cue: z.string().trim().max(160).nullable(),
  afterId: z.string().uuid().nullable(),
});

/** N8/N9: Wenn-Dann-Plan und Ketten-Vorgänger einer eigenen Gewohnheit speichern (leer = Plan entfernen). */
export async function saveHabitPlanAction(payload: unknown): Promise<Result> {
  const { membership, clientId } = await requireClient();
  const p = schema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const cue = p.data.cue || null;
  const after = p.data.afterId === p.data.habitId ? null : p.data.afterId;
  const supabase = await createClient();
  if (!cue && !after) {
    const { error } = await supabase.from("habit_plans").delete().eq("habit_id", p.data.habitId).eq("client_id", clientId);
    if (error) return { ok: false, error: "errors.generic" };
  } else {
    const { error } = await supabase.from("habit_plans").upsert({
      habit_id: p.data.habitId, organization_id: membership.organizationId, client_id: clientId, cue, after_habit_id: after,
    }, { onConflict: "habit_id" });
    if (error) return { ok: false, error: error.message.includes("habit_plan_cycle") ? "smart.habits.cycle" : "errors.generic" };
  }
  revalidatePath("/kunde/gewohnheiten");
  revalidatePath("/kunde");
  return { ok: true };
}
