"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

const birthDateSchema = z.string().trim().transform((v) => v || null)
  .refine((v) => v === null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v >= "1900-01-01" && v <= new Date().toISOString().slice(0, 10)));

/** Kunde trägt seinen Geburtstag selbst ein oder löscht ihn (nur für Geburtstagsgrüße seines Coachs). */
export async function setOwnBirthDateAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId } = await requireClient();
  const parsed = birthDateSchema.safeParse(form.get("birth_date") ?? "");
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_own_birth_date", { p_client: clientId, p_date: parsed.data as string });
  if (error) return { error: "errors.validation" };
  revalidatePath("/kunde/einstellungen");
  return { ok: true, message: "common.savedSuccess" };
}
