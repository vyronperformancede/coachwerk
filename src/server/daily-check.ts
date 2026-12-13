"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { DAILY_KINDS } from "@/lib/loyalty/daily-check";

const schema = z.object({ kind: z.enum(DAILY_KINDS), value: z.number().int().min(1).max(5).nullable() });

/** Ein Tipp: Wert für heute setzen (null = entfernen). */
export async function setDailyCheckAction(kind: string, value: number | null): Promise<{ ok: boolean }> {
  const { clientId } = await requireClient();
  const parsed = schema.safeParse({ kind, value });
  if (!parsed.success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_daily_check", { p_client: clientId, p_kind: parsed.data.kind, p_value: parsed.data.value as number });
  if (!error) revalidatePath("/kunde/fortschritt");
  return { ok: !error };
}
