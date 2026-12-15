"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

const schema = z.object({
  body: z.string().trim().min(20).max(1000).refine((v) => !/[<>]/.test(v)),
  name_mode: z.enum(["first_initial", "first", "anonymous"]),
  consent: z.literal("on"),
});

/** Erfolgsgeschichte schreiben oder ändern (nur die eigene; Freigabe durch den Coach folgt). */
export async function submitTestimonialAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId, membership } = await requireClient();
  if (membership.kind === "personal") return { error: "errors.forbidden" };
  const parsed = schema.safeParse({ body: form.get("body") ?? "", name_mode: form.get("name_mode") ?? "", consent: form.get("consent") ?? "" });
  if (!parsed.success) {
    const consentMissing = parsed.error.issues.some((i) => i.path[0] === "consent");
    return { error: consentMissing ? "loyalty.testimonials.errors.consent" : "loyalty.testimonials.errors.body" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_testimonial", {
    p_client: clientId, p_body: parsed.data.body, p_name_mode: parsed.data.name_mode, p_consent: true,
  });
  if (error) return { error: error.message.includes("invalid_body") ? "loyalty.testimonials.errors.body" : "errors.generic" };
  revalidatePath("/kunde/erfolgsgeschichte");
  return { ok: true, message: "loyalty.testimonials.saved" };
}

/** Erfolgsgeschichte zurückziehen (Widerruf): wird sofort gelöscht. */
export async function withdrawTestimonialAction(): Promise<void> {
  const { clientId } = await requireClient();
  const supabase = await createClient();
  await supabase.rpc("withdraw_testimonial", { p_client: clientId });
  revalidatePath("/kunde/erfolgsgeschichte");
}
