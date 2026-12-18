"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

const flag = z.string().optional().transform((v) => v === "on");
const schema = z.object({
  photos: flag, weight: flag, strength: flag, training: flag, website: flag,
  quote: z.string().trim().max(280).refine((v) => !/[<>]/.test(v)).refine((v) => v === "" || v.length >= 3),
  name_mode: z.enum(["first_initial", "first", "anonymous"]),
  consent: z.literal("on"),
});

/** Freigabe für Erfolgsposts erteilen oder ändern (nur die eigene). */
export async function grantSocialConsentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId, membership } = await requireClient();
  if (membership.kind === "personal") return { error: "errors.forbidden" };
  const get = (k: string) => form.get(k) ?? undefined;
  const parsed = schema.safeParse({
    photos: get("photos"), weight: get("weight"), strength: get("strength"), training: get("training"), website: get("website"),
    quote: form.get("quote") ?? "", name_mode: form.get("name_mode") ?? "", consent: form.get("consent") ?? "",
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === "consent" ? "socialPost.client.errors.consent" : field === "quote" ? "socialPost.client.errors.quote" : "errors.validation" };
  }
  const d = parsed.data;
  if (!d.photos && !d.weight && !d.strength && !d.training && !d.quote) return { error: "socialPost.client.errors.nothing" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("grant_social_consent", {
    p_client: clientId, p_photos: d.photos, p_weight: d.weight, p_strength: d.strength, p_training: d.training,
    p_quote: d.quote, p_name_mode: d.name_mode, p_consent: true, p_website: d.website,
  });
  if (error) {
    return { error: error.message.includes("nothing_selected") ? "socialPost.client.errors.nothing" : error.message.includes("invalid_quote") ? "socialPost.client.errors.quote" : "errors.generic" };
  }
  revalidatePath("/kunde/erfolgspost");
  return { ok: true, message: "socialPost.client.saved" };
}

/** Freigabe widerrufen: wird sofort gelöscht, der Coach wird benachrichtigt. */
export async function withdrawSocialConsentAction(): Promise<void> {
  const { clientId } = await requireClient();
  const supabase = await createClient();
  await supabase.rpc("withdraw_social_consent", { p_client: clientId });
  revalidatePath("/kunde/erfolgspost");
}
