"use server";

import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { shoppingStateSchema } from "@/lib/nutrition/shopping";

/** Zustand der Einkaufsliste speichern (Haken, eigene Artikel, Zeitraum). Kunde und Organisation kommen vom Server. */
export async function saveShoppingStateAction(payload: unknown): Promise<{ ok: boolean; error?: string }> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`shopping:${user.id}`, 120, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const parsed = shoppingStateSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const { period_start, period_days, people, checked, extras } = parsed.data;
  const row = { period_start, period_days, people, checked: [...new Set(checked)], extras };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("client_shopping_lists").select("client_id").eq("client_id", clientId).maybeSingle();
  const { error } = existing
    ? await supabase.from("client_shopping_lists").update(row).eq("client_id", clientId)
    : await supabase.from("client_shopping_lists").insert({ client_id: clientId, organization_id: membership.organizationId, created_by: user.id, ...row });
  return error ? { ok: false, error: "errors.generic" } : { ok: true };
}
