"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";

const schema = z.object({ id: z.string().uuid(), name: z.string().trim().min(2).max(120), agree: z.literal(true) });

/** N13: Kunde bestätigt den Zielvertrag mit seinem Namen (RPC prüft Eigentum und Status). */
export async function signGoalContractAction(payload: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireClient();
  const p = schema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("sign_goal_contract", { p_id: p.data.id, p_name: p.data.name });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/zielvertrag");
  revalidatePath("/kunde");
  return { ok: true };
}
