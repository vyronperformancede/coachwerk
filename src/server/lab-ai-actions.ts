"use server";

import { demoBlocked } from "@/server/demo";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireClient, requireStaff } from "@/server/auth";
import { BUCKET, deleteOwnFile } from "@/server/files";
import { loadEntitlements } from "@/server/billing";
import { labAiState } from "@/server/lab-ai";
import { generateLabExtraction, type LabInput } from "@/server/ai";
import { getT } from "@/i18n/server";
import { rateLimit } from "@/lib/rate-limit";
import { pseudonymize } from "@/lib/ai/guard";
import { LAB_MAX_ROWS, LAB_TEXT_MAX, labSystemPrompt, maskBirthDates, normalizeLabOutput, pdfTextUsable, type LabDraft } from "@/lib/ai/lab-prompt";
import type { ActionState } from "@/lib/action-state";

export type LabExtractResult = { ok: true; draft: LabDraft } | { ok: false; error: string };

const uuid = z.string().uuid();
const IMAGE_EDGE = 2000;

async function pdfText(bytes: Uint8Array): Promise<string> {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    return text;
  } catch {
    return "";
  }
}

/**
 * Laborbefund auslesen: liefert nur einen Vorschlag (Messwert, Wert, Einheit, Referenzbereich). Es wird nichts gespeichert;
 * der Kunde prüft und bestätigt die Werte selbst (saveExtractedLabResultsAction).
 */
export async function extractLabReportAction(fileId: string): Promise<LabExtractResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { user, membership, clientId } = await requireClient();
  if (!uuid.safeParse(fileId).success) return { ok: false, error: "errors.validation" };
  const state = await labAiState(membership.organizationId, membership.kind === "personal");
  if (state === "no_consent") return { ok: false, error: "health.ai.errors.noConsent" };
  if (state !== "ready") return { ok: false, error: "health.ai.errors.unavailable" };

  const supabase = await createClient();
  const { data: file } = await supabase.from("files").select("id, path, mime_type, status, uploaded_by, client_id, purpose")
    .eq("id", fileId).maybeSingle();
  if (!file || file.client_id !== clientId || file.uploaded_by !== user.id || file.purpose !== "lab_report" || file.status !== "ready") {
    return { ok: false, error: "errors.forbidden" };
  }
  if (!rateLimit(`ai-lab:${user.id}`, 5, 10 * 60_000)) return { ok: false, error: "errors.rateLimited" };

  const dl = await supabase.storage.from(BUCKET).download(file.path);
  if (dl.error || !dl.data) return { ok: false, error: "errors.generic" };
  const bytes = new Uint8Array(await dl.data.arrayBuffer());

  // Daten minimieren: PDF mit Text → nur pseudonymisierter Text; Scan/Foto → Bild (verkleinert, ohne Metadaten)
  let input: LabInput;
  if (file.mime_type === "application/pdf") {
    const text = await pdfText(bytes);
    if (pdfTextUsable(text) && text.length <= LAB_TEXT_MAX) {
      const { data: me } = await supabase.from("clients").select("first_name, last_name, email, phone").eq("id", clientId).maybeSingle();
      const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
      const names = [me?.first_name, me?.last_name, me ? `${me.first_name} ${me.last_name ?? ""}`.trim() : null, me?.last_name && me.first_name ? `${me.last_name}, ${me.first_name}` : null, profile?.full_name]
        .filter((n): n is string => !!n && n.trim().length >= 2);
      let masked = pseudonymize(maskBirthDates(text), names).text;
      for (const extra of [me?.email, me?.phone, user.email]) if (extra) masked = masked.split(extra).join("[KONTAKT]");
      input = { kind: "text", text: masked };
    } else {
      input = { kind: "pdf", base64: Buffer.from(bytes).toString("base64") };
    }
  } else {
    try {
      const img = await sharp(bytes, { failOn: "error", limitInputPixels: 80_000_000 }).rotate()
        .resize({ width: IMAGE_EDGE, height: IMAGE_EDGE, fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" }).jpeg({ quality: 88 }).toBuffer();
      input = { kind: "image", base64: img.toString("base64"), mediaType: "image/jpeg" };
    } catch {
      return { ok: false, error: "files.errorType" };
    }
  }

  // Kontingent der Organisation (zählt nur Funktion + Zeitpunkt)
  const { data: allowed, error: quotaError } = await createServiceClient().rpc("ai_consume_quota", { p_org: membership.organizationId, p_feature: "lab_import" });
  if (quotaError) return { ok: false, error: "errors.generic" };
  if (!allowed) return { ok: false, error: "health.ai.errors.quota" };

  const { locale } = await getT();
  const res = await generateLabExtraction(labSystemPrompt(locale), input);
  if (!res.ok) return { ok: false, error: res.error === "refused" ? "health.ai.errors.refused" : res.error === "invalid_output" ? "health.ai.errors.unreadable" : "health.ai.errors.provider" };
  const draft = normalizeLabOutput(res.data, new Date().toISOString().slice(0, 10));
  if (!draft.isLabReport) return { ok: false, error: "health.ai.errors.notLabReport" };
  return { ok: true, draft };
}

const numOrNull = z.union([z.number().finite().min(-1e9).max(1e9), z.null()]);
const textOrNull = (max: number) => z.union([z.string().trim().max(max), z.null()]).transform((v) => (v ? v : null));
const saveSchema = z.object({
  fileId: uuid.nullable(),
  measured_on: z.iso.date(),
  lab_name: textOrNull(120),
  rows: z.array(z.object({
    marker: z.string().trim().min(1).max(80), value: numOrNull, value_text: textOrNull(80), unit: textOrNull(20),
    ref_low: numOrNull, ref_high: numOrNull, ref_text: textOrNull(80),
  })).min(1).max(LAB_MAX_ROWS),
});
export type LabSavePayload = z.input<typeof saveSchema>;

/** Vom Kunden geprüfte Werte speichern (eine Zeile je Messwert, Quelle „Befund“). */
export async function saveExtractedLabResultsAction(payload: LabSavePayload): Promise<ActionState> {
  const { user, clientId, membership } = await requireClient();
  const parsed = saveSchema.safeParse(payload);
  if (!parsed.success) return { error: "errors.validation" };
  const v = parsed.data;
  if (v.measured_on > new Date().toISOString().slice(0, 10)) return { error: "errors.validation" };
  for (const r of v.rows) {
    if (r.value == null && !r.value_text) return { error: "health.errors.valueMissing" };
    if (r.ref_low != null && r.ref_high != null && r.ref_low > r.ref_high) return { error: "health.errors.range" };
  }
  const supabase = await createClient();
  if (v.fileId) {
    const { data: f } = await supabase.from("files").select("id").eq("id", v.fileId).eq("client_id", clientId).eq("uploaded_by", user.id).eq("purpose", "lab_report").maybeSingle();
    if (!f) return { error: "errors.forbidden" };
  }
  const { error } = await supabase.from("lab_results").insert(v.rows.map((r) => ({
    ...r, value_text: r.value == null ? r.value_text : null, measured_on: v.measured_on, lab_name: v.lab_name,
    organization_id: membership.organizationId, client_id: clientId, file_id: v.fileId, source: "lab_report",
  })));
  if (error) return { error: error.message.includes("row-level security") ? "health.errors.moduleOff" : "errors.generic" };
  revalidatePath("/kunde/laborwerte");
  return { ok: true, message: "health.ai.saved" };
}

/** Hochgeladenen Befund verwerfen (nur eigener, noch nicht mit Werten verknüpfter Befund). */
export async function discardLabReportAction(fileId: string): Promise<ActionState> {
  const { user, clientId } = await requireClient();
  if (!uuid.safeParse(fileId).success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: f } = await supabase.from("files").select("id").eq("id", fileId).eq("client_id", clientId).eq("uploaded_by", user.id).eq("purpose", "lab_report").maybeSingle();
  if (!f) return { error: "errors.forbidden" };
  const { count } = await supabase.from("lab_results").select("id", { count: "exact", head: true }).eq("file_id", fileId);
  if (!count) await deleteOwnFile(supabase, fileId);
  return { ok: true };
}

/** Einwilligung des Kunden in das KI-Auslesen (freiwillig, jederzeit widerrufbar). */
export async function grantLabAiConsentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requireClient();
  if (form.get("accept") !== "on") return { error: "ai.consent.acceptRequired" };
  const supabase = await createClient();
  const { data: doc } = await supabase.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_lab_import")
    .not("published_at", "is", null).order("version", { ascending: false }).limit(1).maybeSingle();
  if (!doc) return { error: "errors.generic" };
  const { error } = await supabase.from("consent_records").insert({ user_id: user.id, organization_id: null, consent_document_id: doc.id, granted: true, source: "web" });
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde/laborwerte");
  revalidatePath("/kunde/einstellungen");
  return { ok: true };
}

/** Aktivierung durch die Coach-Organisation (Inhaber/Admin) mit Bestätigung der Hinweise. */
export async function setOrgLabImportAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user, permissions } = await requireStaff();
  if (!permissions.has("organization.manage")) return { error: "errors.forbidden" };
  const parsed = z.object({ enabled: z.enum(["0", "1"]), accept: z.literal("on").optional() }).safeParse({
    enabled: form.get("enabled"), accept: form.get("accept") ?? undefined,
  });
  if (!parsed.success) return { error: "errors.validation" };
  const enabled = parsed.data.enabled === "1";
  if (enabled && parsed.data.accept !== "on") return { error: "ai.settings.acceptRequired" };
  const ent = await loadEntitlements(membership.organizationId);
  if (enabled && !ent?.features.includes("lab_ai")) return { error: "health.ai.errors.unavailable" };
  const supabase = await createClient();
  const { error } = await supabase.from("organization_ai_settings").upsert({
    organization_id: membership.organizationId, lab_import_enabled: enabled, changed_by: user.id, changed_at: new Date().toISOString(),
  });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/einstellungen");
  return { ok: true };
}
