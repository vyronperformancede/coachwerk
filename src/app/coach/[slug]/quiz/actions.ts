"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { clientIp } from "@/lib/request";
import { rateLimit } from "@/lib/rate-limit";
import { isQuizAnswers } from "@/lib/lead-quiz";
import type { ActionState } from "@/lib/action-state";

const slugRe = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;

/** Lead-Quiz absenden → Interessent im CRM (Quelle „quiz“). Nur mit Einwilligung; ohne Absenden wird nichts gespeichert. */
export async function submitLeadQuizAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  // Honeypot: Bots füllen das versteckte Feld aus – stillschweigend „erfolgreich“ antworten
  if (String(form.get("website") ?? "") !== "") return { ok: true, message: "leadQuiz.contact.sent" };
  if (!rateLimit(`lead-quiz:${await clientIp()}`, 5, 10 * 60_000)) return { error: "errors.rateLimited" };
  let answers: unknown = null;
  try { answers = JSON.parse(String(form.get("answers") ?? "")); } catch { /* ungültig */ }
  if (!isQuizAnswers(answers)) return { error: "leadQuiz.errors.answers" };
  const parsed = z.object({
    slug: z.string().regex(slugRe),
    firstName: z.string().trim().min(1).max(80), lastName: z.string().trim().max(80),
    email: z.string().trim().email().max(200), phone: z.string().trim().max(40),
    message: z.string().trim().max(1000), consent: z.literal(true),
  }).safeParse({
    slug: form.get("slug"), firstName: form.get("firstName"), lastName: form.get("lastName") ?? "", email: form.get("email"),
    phone: form.get("phone") ?? "", message: form.get("message") ?? "", consent: form.get("consent") === "on",
  });
  if (!parsed.success) {
    const keys = new Set(parsed.error.issues.map((i) => String(i.path[0])));
    return { error: keys.has("consent") ? "leads.public.errors.consent" : keys.has("email") ? "errors.invalidEmail" : "errors.validation" };
  }
  const p = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_lead_quiz", {
    p_slug: p.slug, p_first_name: p.firstName, p_last_name: p.lastName, p_email: p.email, p_phone: p.phone,
    p_answers: answers, p_message: p.message, p_privacy_consent: true,
  });
  if (error) {
    const m = error.message;
    return { error: m.includes("rate_limited") ? "errors.rateLimited" : m.includes("not_found") ? "leadQuiz.errors.unavailable"
      : m.includes("invalid_email") ? "errors.invalidEmail" : m.includes("invalid_") ? "errors.validation" : "errors.generic" };
  }
  return { ok: true, message: "leadQuiz.contact.sent" };
}
