"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, requireUser } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

// Wunschliste für Coaches (Zielgruppe „coach“) und Klienten/Selbst-Tracker („user“). Sichtbarkeit und Limits regelt RLS.

const wishSchema = z.object({
  title: z.string().trim().min(5).max(120),
  body: z.string().trim().max(1000).transform((v) => v || null),
});

const paths = () => { revalidatePath("/app/wuensche"); revalidatePath("/kunde/wuensche"); };

export async function createWishAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = wishSchema.safeParse({ title: form.get("title"), body: form.get("body") ?? "" });
  if (!parsed.success) return { error: "errors.validation", fieldErrors: { title: "errors.validation" } };
  const audience = (await getActiveMembership("staff")) ? "coach" : "user";
  const supabase = await createClient();
  // ID vorab erzeugen (kein INSERT … RETURNING)
  const { error } = await supabase.from("feature_wishes").insert({ id: randomUUID(), user_id: user.id, audience, ...parsed.data });
  if (error) return { error: error.message.includes("wish_limit") ? "adminGrowth.wishes.limit" : "errors.generic" };
  paths();
  return { ok: true, message: "adminGrowth.wishes.saved" };
}

export async function toggleWishVoteAction(id: string): Promise<{ voted: boolean; votes: number } | null> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("toggle_wish_vote", { p_wish: id });
  if (error) return null;
  paths();
  return data as unknown as { voted: boolean; votes: number };
}

export async function deleteOwnWishAction(id: string) {
  const user = await requireUser();
  if (!z.uuid().safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("feature_wishes").delete().eq("id", id).eq("user_id", user.id).eq("status", "new");
  paths();
}
