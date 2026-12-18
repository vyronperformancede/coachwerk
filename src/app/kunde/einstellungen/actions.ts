"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { isClientNavPath, NAV_ORDER_MAX } from "@/lib/nav-order";
import type { ActionState } from "@/lib/action-state";

/** Persönliche Menü-Reihenfolge der Kunden-App speichern (nur eigenes Profil, RLS). reset = Standardreihenfolge. */
export async function saveClientNavOrderAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requireClient();
  const reset = form.get("reset") === "1";
  const parsed = z.array(z.string().refine(isClientNavPath)).max(NAV_ORDER_MAX).safeParse(form.getAll("item"));
  if (!parsed.success) return { error: "errors.validation" };
  const order = reset ? null : Array.from(new Set(parsed.data));
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ client_nav_order: order && order.length > 0 ? order : null }).eq("id", user.id);
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde", "layout");
  return { ok: true, message: reset ? "settings.navOrder.resetDone" : "common.savedSuccess" };
}
