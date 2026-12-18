"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { clientIp } from "@/lib/request";
import { rateLimit } from "@/lib/rate-limit";
import type { ActionState } from "@/lib/action-state";

const refSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,24}$/).nullable().catch(null);
const slugRe = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;

function mapError(message?: string): string {
  if (!message) return "errors.generic";
  if (message.includes("consent_required")) return "leads.public.errors.consent";
  if (message.includes("invalid_email")) return "errors.invalidEmail";
  if (message.includes("rate_limited")) return "errors.rateLimited";
  if (message.includes("not_found")) return "errors.notFound";
  if (message.includes("invalid_")) return "errors.validation";
  return "errors.generic";
}

/** Kontaktformular der öffentlichen Coach-Website → Interessent im CRM (Quelle „website“). */
export async function submitSiteContactAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  // Honeypot: Bots füllen das versteckte Feld aus – stillschweigend „erfolgreich“ antworten
  if (String(form.get("website") ?? "") !== "") return { ok: true, message: "coachSite.contactSent" };
  if (!rateLimit(`site-contact:${await clientIp()}`, 5, 10 * 60_000)) return { error: "errors.rateLimited" };
  const parsed = z.object({
    slug: z.string().regex(slugRe),
    firstName: z.string().trim().min(1).max(80), lastName: z.string().trim().max(80),
    email: z.string().trim().email().max(200), phone: z.string().trim().max(40),
    message: z.string().trim().min(1).max(3000), consent: z.literal(true), ref: refSchema,
  }).safeParse({
    slug: form.get("slug"), firstName: form.get("firstName"), lastName: form.get("lastName") ?? "", email: form.get("email"),
    phone: form.get("phone") ?? "", message: form.get("message"), consent: form.get("consent") === "on", ref: form.get("ref") ?? "",
  });
  if (!parsed.success) {
    const keys = new Set(parsed.error.issues.map((i) => String(i.path[0])));
    return { error: keys.has("consent") ? "leads.public.errors.consent" : keys.has("email") ? "errors.invalidEmail" : "errors.validation" };
  }
  const p = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_site_contact", {
    p_slug: p.slug, p_first_name: p.firstName, p_last_name: p.lastName, p_email: p.email, p_phone: p.phone, p_message: p.message, p_privacy_consent: true, p_ref: p.ref ?? undefined,
  });
  if (error) return { error: mapError(error.message) };
  return { ok: true, message: "coachSite.contactSent" };
}

/** Warteliste der öffentlichen Coach-Website → Interessent mit Status „Warteliste“, Antwort mit Platz. */
export async function submitSiteWaitlistAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (String(form.get("website") ?? "") !== "") return { ok: true, message: "coachGrowth.public.waitlistDone", data: { n: "1" } };
  if (!rateLimit(`site-waitlist:${await clientIp()}`, 5, 10 * 60_000)) return { error: "errors.rateLimited" };
  const parsed = z.object({
    slug: z.string().regex(slugRe), firstName: z.string().trim().min(1).max(80), email: z.string().trim().email().max(200),
    goal: z.string().trim().max(500), consent: z.literal(true), ref: refSchema,
  }).safeParse({
    slug: form.get("slug"), firstName: form.get("firstName"), email: form.get("email"), goal: form.get("goal") ?? "",
    consent: form.get("consent") === "on", ref: form.get("ref") ?? "",
  });
  if (!parsed.success) {
    const keys = new Set(parsed.error.issues.map((i) => String(i.path[0])));
    return { error: keys.has("consent") ? "leads.public.errors.consent" : keys.has("email") ? "errors.invalidEmail" : "errors.validation" };
  }
  const p = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_site_waitlist", {
    p_slug: p.slug, p_first_name: p.firstName, p_email: p.email, p_goal: p.goal, p_privacy_consent: true, p_ref: p.ref ?? undefined,
  });
  if (error) return { error: error.message.includes("already_listed") ? "coachGrowth.public.alreadyListed" : mapError(error.message) };
  return { ok: true, message: "coachGrowth.public.waitlistDone", data: { n: String(data ?? 1) } };
}
