"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { ALL_WIDGETS } from "@/lib/dashboard-widgets";
import type { ActionState } from "@/lib/action-state";

/** Persönliche Dashboard-Anordnung speichern (nur eigenes Profil, RLS). Leere Eingabe mit reset = Standard. */
export async function saveDashboardWidgetsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requireStaff();
  const reset = form.get("resetLayout") === "1";
  const parsed = z.array(z.enum(ALL_WIDGETS)).max(ALL_WIDGETS.length).safeParse(form.getAll("widget"));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ dashboard_widgets: reset ? null : Array.from(new Set(parsed.data)) }).eq("id", user.id);
  if (error) return { error: "errors.generic" };
  revalidatePath("/app");
  return { ok: true, message: "common.savedSuccess" };
}
