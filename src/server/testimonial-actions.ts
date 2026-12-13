"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission, requireStaff } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

/** Kunden um eine Erfolgsgeschichte bitten (Zugriff auf den Kunden wird in der Datenbank geprüft). */
export async function requestTestimonialAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const parsed = z.string().uuid().safeParse(form.get("clientId"));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_testimonial", { p_client: parsed.data });
  if (error) return { error: error.message.includes("no_account") ? "loyalty.testimonials.coach.noAccount" : error.message.includes("forbidden") ? "errors.forbidden" : "errors.generic" };
  revalidatePath(`/app/kunden/${parsed.data}`);
  if (data === "recent") return { error: "loyalty.testimonials.coach.recent" };
  if (data === "exists") return { error: "loyalty.testimonials.coach.exists" };
  return { ok: true, message: "loyalty.testimonials.coach.requested" };
}

/** Erfolgsgeschichte veröffentlichen oder ausblenden (Website-Recht; der Text bleibt unverändert). */
export async function setTestimonialStatusAction(form: FormData): Promise<void> {
  await requirePermission("organization.manage");
  const parsed = z.object({ id: z.string().uuid(), status: z.enum(["published", "hidden"]) })
    .safeParse({ id: form.get("id"), status: form.get("status") });
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase.rpc("set_testimonial_status", { p_id: parsed.data.id, p_status: parsed.data.status });
  revalidatePath("/app/website");
}
