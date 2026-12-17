import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { AiFeature } from "@/lib/ai/guard";
import { CHECKIN_OUTPUT_SCHEMA, checkinOutputSchema, type CheckinAiOutput } from "@/lib/ai/checkin-prompt";
import { LAB_OUTPUT_SCHEMA, labOutputSchema, type LabAiOutput } from "@/lib/ai/lab-prompt";
import { MENU_OUTPUT_SCHEMA, menuOutputSchema, type MenuAiOutput } from "@/lib/ai/menu-prompt";
import { FRIDGE_OUTPUT_SCHEMA, fridgeOutputSchema, type FridgeAiOutput } from "@/lib/ai/fridge-prompt";
import { planAiOutputSchema, planOutputSchema, type PlanAiOutput, type PlanMode } from "@/lib/ai/plan-prompt";
import { VOICE_OUTPUT_SCHEMA, voiceOutputSchema, type VoiceAiOutput } from "@/lib/ai/voice-checkin-prompt";
import { CHAT_REPLY_OUTPUT_SCHEMA, chatReplyOutputSchema, type ChatReplyAiOutput } from "@/lib/ai/chat-reply-prompt";

/**
 * KI-Assistent – Anbieter-Anbindung (Anthropic Claude).
 *
 * Aktiv nur, wenn ANTHROPIC_API_KEY gesetzt ist. Zusätzlich prüfen die Aufrufer: globaler Schalter
 * `module.ai_assistant` + Tariffunktion `ai_assistant` (beides in den Ansprüchen der Organisation), Aktivierung durch die
 * Organisation, Einwilligung des Kunden, Kontingent (`ai_consume_quota`) und `isProhibitedRequest`.
 * Eingaben werden vorher pseudonymisiert (src/lib/ai/guard.ts). Ein- und Ausgaben werden weder gespeichert noch geloggt.
 */

/** Standardmodell; per AI_MODEL änderbar (z. B. günstigeres Modell nach Kostenfreigabe). */
export const DEFAULT_AI_MODEL = "claude-sonnet-5-5";

export function aiStatus(): { available: boolean; reason?: "not_configured" } {
  return process.env.ANTHROPIC_API_KEY ? { available: true } : { available: false, reason: "not_configured" };
}

let client: Anthropic | null = null;
function getClient() {
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 90_000, maxRetries: 1 });
  return client;
}

export type AiResult<T> = { ok: true; data: T } | { ok: false; error: "not_configured" | "refused" | "invalid_output" | "provider_error" };

/** Strukturierter Entwurf zu einem Check-in. `system` ist stabil (gecacht), `context` ist bereits pseudonymisiert. */
export async function generateCheckinDraft(system: string, context: string, feature: AiFeature = "summarize_checkins"): Promise<AiResult<CheckinAiOutput>> {
  void feature;
  if (!aiStatus().available) return { ok: false, error: "not_configured" };
  try {
    const res = await getClient().beta.messages.create({
      model: process.env.AI_MODEL || DEFAULT_AI_MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: context }],
      output_config: { effort: "medium", format: { type: "json_schema", schema: CHECKIN_OUTPUT_SCHEMA as unknown as Record<string, unknown> } },
    });
    if (res.stop_reason === "refusal") return { ok: false, error: "refused" };
    if (res.stop_reason === "max_tokens") return { ok: false, error: "invalid_output" };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let json: unknown;
    try { json = JSON.parse(text); } catch { return { ok: false, error: "invalid_output" }; }
    const parsed = checkinOutputSchema.safeParse(json);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: "invalid_output" };
  } catch (e) {
    // Nur den Fehlertyp protokollieren – nie Inhalte
    console.error("ai_provider_error", e instanceof Anthropic.APIError ? e.status : "network");
    return { ok: false, error: "provider_error" };
  }
}

/** Standardmodell für das Auslesen von Laborbefunden; per AI_LAB_MODEL änderbar. */
export const DEFAULT_LAB_MODEL = "claude-sonnet-5-5";

export type LabInput =
  | { kind: "text"; text: string }
  | { kind: "pdf"; base64: string }
  | { kind: "image"; base64: string; mediaType: "image/jpeg" | "image/png" | "image/webp" };

/** Messwerte aus einem Laborbefund auslesen (nur Struktur, keine Bewertung). Inhalte werden weder gespeichert noch geloggt. */
export async function generateLabExtraction(system: string, input: LabInput): Promise<AiResult<LabAiOutput>> {
  if (!aiStatus().available) return { ok: false, error: "not_configured" };
  const instruction = "Lies die Messwerte aus diesem Laborbefund aus.";
  const content: Anthropic.Beta.BetaContentBlockParam[] = input.kind === "text"
    ? [{ type: "text", text: `<befund>\n${input.text}\n</befund>` }, { type: "text", text: instruction }]
    : input.kind === "pdf"
      ? [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: input.base64 } }, { type: "text", text: instruction }]
      : [{ type: "image", source: { type: "base64", media_type: input.mediaType, data: input.base64 } }, { type: "text", text: instruction }];
  try {
    const res = await getClient().beta.messages.create({
      model: process.env.AI_LAB_MODEL || DEFAULT_LAB_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content }],
      output_config: { effort: "medium", format: { type: "json_schema", schema: LAB_OUTPUT_SCHEMA as unknown as Record<string, unknown> } },
    });
    if (res.stop_reason === "refusal") return { ok: false, error: "refused" };
    if (res.stop_reason === "max_tokens") return { ok: false, error: "invalid_output" };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let json: unknown;
    try { json = JSON.parse(text); } catch { return { ok: false, error: "invalid_output" }; }
    const parsed = labOutputSchema.safeParse(json);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: "invalid_output" };
  } catch (e) {
    console.error("ai_provider_error", e instanceof Anthropic.APIError ? e.status : "network");
    return { ok: false, error: "provider_error" };
  }
}

/** Standardmodell für den Speisekarten-Scanner; per AI_MENU_MODEL änderbar (z. B. claude-haiku-5-5 nach Test). */
export const DEFAULT_MENU_MODEL = "claude-sonnet-5-5";

/** Gerichte von Speisekarten-Fotos lesen und Nährwerte schätzen. Fotos und Ergebnis werden weder gespeichert noch geloggt. */
export async function generateMenuEstimates(system: string, userText: string, images: { base64: string; mediaType: "image/jpeg" }[]): Promise<AiResult<MenuAiOutput>> {
  if (!aiStatus().available) return { ok: false, error: "not_configured" };
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...images.map((img) => ({ type: "image" as const, source: { type: "base64" as const, media_type: img.mediaType, data: img.base64 } })),
    { type: "text", text: userText },
  ];
  try {
    const res = await getClient().beta.messages.create({
      model: process.env.AI_MENU_MODEL || DEFAULT_MENU_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content }],
      output_config: { effort: "low", format: { type: "json_schema", schema: MENU_OUTPUT_SCHEMA as unknown as Record<string, unknown> } },
    });
    if (res.stop_reason === "refusal") return { ok: false, error: "refused" };
    if (res.stop_reason === "max_tokens") return { ok: false, error: "invalid_output" };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let json: unknown;
    try { json = JSON.parse(text); } catch { return { ok: false, error: "invalid_output" }; }
    const parsed = menuOutputSchema.safeParse(json);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: "invalid_output" };
  } catch (e) {
    console.error("ai_provider_error", e instanceof Anthropic.APIError ? e.status : "network");
    return { ok: false, error: "provider_error" };
  }
}

/** Standardmodell für Antwortvorschläge im Chat; per AI_CHAT_MODEL änderbar (z. B. claude-haiku-5-5 nach Test). */
export const DEFAULT_CHAT_MODEL = "claude-sonnet-5-5";

/** Antwortvorschläge im Stil des Coaches. `context` ist bereits pseudonymisiert; nichts wird gespeichert oder geloggt. */
export async function generateChatReplies(system: string, context: string): Promise<AiResult<ChatReplyAiOutput>> {
  if (!aiStatus().available) return { ok: false, error: "not_configured" };
  try {
    const res = await getClient().beta.messages.create({
      model: process.env.AI_CHAT_MODEL || DEFAULT_CHAT_MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: context }],
      output_config: { effort: "low", format: { type: "json_schema", schema: CHAT_REPLY_OUTPUT_SCHEMA as unknown as Record<string, unknown> } },
    });
    if (res.stop_reason === "refusal") return { ok: false, error: "refused" };
    if (res.stop_reason === "max_tokens") return { ok: false, error: "invalid_output" };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let json: unknown;
    try { json = JSON.parse(text); } catch { return { ok: false, error: "invalid_output" }; }
    const parsed = chatReplyOutputSchema.safeParse(json);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: "invalid_output" };
  } catch (e) {
    console.error("ai_provider_error", e instanceof Anthropic.APIError ? e.status : "network");
    return { ok: false, error: "provider_error" };
  }
}

/** Standardmodell für den KI-Planentwurf; per AI_PLAN_MODEL änderbar. */
export const DEFAULT_PLAN_MODEL = "claude-sonnet-5-5";

/**
 * Trainings- und/oder Ernährungsplan aus der Anamnese entwerfen. `system` enthält die Kataloge (stabil, gecacht),
 * `userText` ist bereits pseudonymisiert. Ein- und Ausgaben werden weder gespeichert noch geloggt.
 */
export async function generatePlanDraft(system: string, userText: string, mode: PlanMode): Promise<AiResult<PlanAiOutput>> {
  if (!aiStatus().available) return { ok: false, error: "not_configured" };
  try {
    const res = await getClient().beta.messages.create({
      model: process.env.AI_PLAN_MODEL || DEFAULT_PLAN_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: userText }],
      output_config: { effort: "medium", format: { type: "json_schema", schema: planOutputSchema(mode) as unknown as Record<string, unknown> } },
    }, { timeout: 150_000 });
    if (res.stop_reason === "refusal") return { ok: false, error: "refused" };
    if (res.stop_reason === "max_tokens") return { ok: false, error: "invalid_output" };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let json: unknown;
    try { json = JSON.parse(text); } catch { return { ok: false, error: "invalid_output" }; }
    const parsed = planAiOutputSchema.safeParse(json);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: "invalid_output" };
  } catch (e) {
    console.error("ai_provider_error", e instanceof Anthropic.APIError ? e.status : "network");
    return { ok: false, error: "provider_error" };
  }
}

/** Standardmodell für das Kühlschrank-Rezept; per AI_FRIDGE_MODEL änderbar (z. B. claude-haiku-5-5 nach Test). */
export const DEFAULT_FRIDGE_MODEL = "claude-sonnet-5-5";

/** Zutaten auf Kühlschrank-Fotos erkennen (oder geprüfte Liste) und Rezepte vorschlagen. Fotos und Ergebnis werden weder gespeichert noch geloggt. */
export async function generateFridgeRecipes(system: string, userText: string, images: { base64: string; mediaType: "image/jpeg" }[]): Promise<AiResult<FridgeAiOutput>> {
  if (!aiStatus().available) return { ok: false, error: "not_configured" };
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...images.map((img) => ({ type: "image" as const, source: { type: "base64" as const, media_type: img.mediaType, data: img.base64 } })),
    { type: "text", text: userText },
  ];
  try {
    const res = await getClient().beta.messages.create({
      model: process.env.AI_FRIDGE_MODEL || DEFAULT_FRIDGE_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content }],
      output_config: { effort: "low", format: { type: "json_schema", schema: FRIDGE_OUTPUT_SCHEMA as unknown as Record<string, unknown> } },
    });
    if (res.stop_reason === "refusal") return { ok: false, error: "refused" };
    if (res.stop_reason === "max_tokens") return { ok: false, error: "invalid_output" };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let json: unknown;
    try { json = JSON.parse(text); } catch { return { ok: false, error: "invalid_output" }; }
    const parsed = fridgeOutputSchema.safeParse(json);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: "invalid_output" };
  } catch (e) {
    console.error("ai_provider_error", e instanceof Anthropic.APIError ? e.status : "network");
    return { ok: false, error: "provider_error" };
  }
}

/** Standardmodell für den Sprach-Check-in; per AI_VOICE_MODEL änderbar (z. B. claude-haiku-5-5 nach Test). */
export const DEFAULT_VOICE_MODEL = "claude-sonnet-5-5";

/** Gesprochenen Check-in den Fragen zuordnen und zusammenfassen. `context` ist bereits pseudonymisiert; nichts wird geloggt. */
export async function generateVoiceCheckin(system: string, context: string): Promise<AiResult<VoiceAiOutput>> {
  if (!aiStatus().available) return { ok: false, error: "not_configured" };
  try {
    const res = await getClient().beta.messages.create({
      model: process.env.AI_VOICE_MODEL || DEFAULT_VOICE_MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: context }],
      output_config: { effort: "low", format: { type: "json_schema", schema: VOICE_OUTPUT_SCHEMA as unknown as Record<string, unknown> } },
    });
    if (res.stop_reason === "refusal") return { ok: false, error: "refused" };
    if (res.stop_reason === "max_tokens") return { ok: false, error: "invalid_output" };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let json: unknown;
    try { json = JSON.parse(text); } catch { return { ok: false, error: "invalid_output" }; }
    const parsed = voiceOutputSchema.safeParse(json);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: "invalid_output" };
  } catch (e) {
    console.error("ai_provider_error", e instanceof Anthropic.APIError ? e.status : "network");
    return { ok: false, error: "provider_error" };
  }
}
