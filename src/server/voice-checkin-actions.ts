"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireClient, requireStaff } from "@/server/auth";
import { demoBlocked } from "@/server/demo";
import { getT } from "@/i18n/server";
import { rateLimit } from "@/lib/rate-limit";
import { pseudonymize, restore } from "@/lib/ai/guard";
import {
  buildVoiceContext, cleanTranscript, MIN_TRANSCRIPT, normalizeVoiceOutput, redactProhibited, voiceQuestions, voiceSystemPrompt,
  type VoiceLocale,
} from "@/lib/ai/voice-checkin-prompt";
import type { Answers, Question } from "@/lib/checkins/questions";
import { generateVoiceCheckin } from "@/server/ai";
import { voiceCheckinOrgState } from "@/server/voice-checkin";
import type { ActionState } from "@/lib/action-state";

export type VoiceFillResult =
  | { ok: true; answers: Answers; filledKeys: string[]; summary: string; points: string[]; note: string; redacted: boolean }
  | { ok: false; error: string };

const fillSchema = z.object({ checkinId: z.string().uuid(), transcript: z.string().max(6000) });

/**
 * Check-in aus gesprochenem (oder getipptem) Text vorausfüllen. Gibt nur Vorschläge zurück – eingereicht wird erst,
 * wenn der Kunde selbst auf „Einreichen“ tippt. Text und Zusammenfassung werden für den Coach gespeichert, kein Audio.
 */
export async function fillCheckinFromVoiceAction(payload: unknown): Promise<VoiceFillResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { user, clientId, firstName, lastName } = await requireClient();
  const parsed = fillSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const transcript = cleanTranscript(parsed.data.transcript);
  if (transcript.length < MIN_TRANSCRIPT) return { ok: false, error: "voiceCheckin.errors.tooShort" };

  // Check-in (RLS: nur eigene) und Fragen-Snapshot
  const supabase = await createClient();
  const { data: checkin } = await supabase.from("checkins").select("id, client_id, status, questions").eq("id", parsed.data.checkinId).maybeSingle();
  if (!checkin || checkin.client_id !== clientId) return { ok: false, error: "errors.forbidden" };
  if (checkin.status !== "open" && checkin.status !== "submitted") return { ok: false, error: "checkinClient.locked" };
  if (!Array.isArray(checkin.questions)) return { ok: false, error: "errors.generic" };
  const qs = checkin.questions as unknown as Question[];
  if (!voiceQuestions(qs).length) return { ok: false, error: "voiceCheckin.errors.noQuestions" };

  if (!rateLimit(`ai-voice:${user.id}`, 5, 10 * 60_000)) return { ok: false, error: "errors.rateLimited" };

  // Ausgeschlossene Themen nie übertragen; Namen/Kontaktdaten pseudonymisieren
  const redacted = redactProhibited(transcript);
  if (redacted.text.length < MIN_TRANSCRIPT) return { ok: false, error: "voiceCheckin.errors.onlyExcluded" };
  const names = [firstName, lastName, lastName ? `${firstName} ${lastName}` : null].filter((n): n is string => !!n);
  const { locale } = await getT();
  const pseudo = pseudonymize(buildVoiceContext(qs, redacted.text), names);

  // Schranken erneut prüfen und Kontingent zählen (Funktion + Zeitpunkt, keine Inhalte)
  const service = createServiceClient();
  const { data: consumed, error: consumeError } = await service.rpc("voice_checkin_consume", { p_checkin: checkin.id, p_user: user.id });
  if (consumeError) return { ok: false, error: "errors.generic" };
  if (consumed === "quota") return { ok: false, error: "voiceCheckin.errors.quota" };
  if (consumed === "no_consent") return { ok: false, error: "voiceCheckin.errors.noConsent" };
  if (consumed === "locked") return { ok: false, error: "checkinClient.locked" };
  if (consumed !== "ok") return { ok: false, error: "voiceCheckin.errors.unavailable" };

  const lang = (["de", "en", "tr"].includes(locale) ? locale : "de") as VoiceLocale;
  const res = await generateVoiceCheckin(voiceSystemPrompt(lang), pseudo.text);
  if (!res.ok) return { ok: false, error: res.error === "refused" ? "voiceCheckin.errors.refused" : "voiceCheckin.errors.provider" };
  const fill = normalizeVoiceOutput(qs, res.data, (s) => restore(s, pseudo.map, firstName));
  if (!fill.filledKeys.length && !fill.summary) return { ok: false, error: "voiceCheckin.errors.nothingFound" };

  const { error: saveError } = await service.rpc("voice_checkin_save", {
    p_checkin: checkin.id, p_user: user.id, p_transcript: transcript, p_summary: fill.summary, p_points: fill.points, p_filled: fill.filledKeys,
  });
  if (saveError) return { ok: false, error: "errors.generic" };
  revalidatePath(`/kunde/check-ins/${checkin.id}`);
  return { ok: true, ...fill, redacted: redacted.removed > 0 };
}

/** Gespeicherten Text + Zusammenfassung verwerfen (solange der Check-in bearbeitbar ist). */
export async function discardVoiceNoteAction(checkinId: string): Promise<{ ok: boolean }> {
  await requireClient();
  if (!z.string().uuid().safeParse(checkinId).success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("checkin_voice_notes").delete().eq("checkin_id", checkinId);
  revalidatePath(`/kunde/check-ins/${checkinId}`);
  return { ok: !error };
}

/** Aktivierung/Deaktivierung durch die Organisation (Inhaber/Admin) mit Bestätigung der Hinweise. */
export async function setOrgVoiceCheckinAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user, permissions } = await requireStaff();
  if (!permissions.has("organization.manage")) return { error: "errors.forbidden" };
  const parsed = z.object({ enabled: z.enum(["0", "1"]), accept: z.literal("on").optional() }).safeParse({
    enabled: form.get("enabled"), accept: form.get("accept") ?? undefined,
  });
  if (!parsed.success) return { error: "errors.validation" };
  const enabled = parsed.data.enabled === "1";
  if (enabled && parsed.data.accept !== "on") return { error: "ai.settings.acceptRequired" };
  const state = await voiceCheckinOrgState(membership.organizationId);
  if (enabled && state !== "org_disabled" && state !== "ready") return { error: "voiceCheckin.errors.unavailable" };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("organization_ai_settings").select("organization_id").eq("organization_id", membership.organizationId).maybeSingle();
  const row = { voice_checkin_enabled: enabled, changed_by: user.id, changed_at: new Date().toISOString() };
  const { error } = existing
    ? await supabase.from("organization_ai_settings").update(row).eq("organization_id", membership.organizationId)
    : await supabase.from("organization_ai_settings").insert({ organization_id: membership.organizationId, ...row });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/einstellungen");
  revalidatePath("/app/check-ins", "layout");
  return { ok: true };
}

/** Einwilligung des Kunden (freiwillig, jederzeit in den Einstellungen widerrufbar). */
export async function grantVoiceCheckinConsentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requireClient();
  if (form.get("accept") !== "on") return { error: "ai.consent.acceptRequired" };
  const supabase = await createClient();
  const { data: doc } = await supabase.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_voice_checkin")
    .not("published_at", "is", null).order("version", { ascending: false }).limit(1).maybeSingle();
  if (!doc) return { error: "errors.generic" };
  const { error } = await supabase.from("consent_records").insert({ user_id: user.id, organization_id: null, consent_document_id: doc.id, granted: true, source: "web" });
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde/einstellungen");
  revalidatePath("/kunde/check-ins", "layout");
  return { ok: true };
}
