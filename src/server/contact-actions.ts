"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import type { ActionState } from "@/lib/action-state";

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  topic: z.enum(["general", "sales", "support", "privacy", "feedback", "feature"]),
  message: z.string().trim().min(10).max(4000),
  consent: z.literal(true),
});

/** Öffentliches Kontaktformular: Honeypot, Rate Limit je IP (App) und je E-Mail (DB). */
export async function submitContactAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (String(form.get("website") ?? "") !== "") return { ok: true, message: "site.contact.sent" };
  const ip = await clientIp();
  if (!rateLimit(`contact:${ip}`, 5, 60 * 60_000)) return { error: "site.contact.rateLimited" };
  const raw = { name: form.get("name"), email: form.get("email"), topic: form.get("topic"), message: form.get("message"), consent: form.get("consent") === "on" };
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const consentIssue = parsed.error.issues.some((i) => i.path[0] === "consent");
    return { error: consentIssue ? "site.contact.consentRequired" : "errors.validation", data: { name: String(raw.name ?? ""), email: String(raw.email ?? ""), topic: String(raw.topic ?? ""), message: String(raw.message ?? "") } };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_contact_request", {
    p_name: parsed.data.name, p_email: parsed.data.email, p_topic: parsed.data.topic, p_message: parsed.data.message, p_consent: true,
  });
  if (error) return { error: error.message.includes("rate_limited") ? "site.contact.rateLimited" : "errors.generic" };
  return { ok: true, message: "site.contact.sent" };
}
