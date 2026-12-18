"use server";

import { demoBlocked, isDemoSession } from "@/server/demo";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { sniffFile } from "@/lib/files/sniff";
import { lines, SITE_FORMATS } from "@/lib/site";
import type { ActionState } from "@/lib/action-state";

const opt = (max: number) => z.string().trim().max(max).transform((v) => (v ? v : null));

export async function saveSiteAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership } = await requirePermission("organization.manage");
  const parsed = z.object({
    headline: opt(160), about: opt(6000), location_text: opt(160),
    seo_title: opt(70), seo_description: opt(170), imprint: opt(8000), privacy: opt(30000),
    qualifications: z.string().max(5000), focus_areas: z.string().max(2000), languages: z.string().max(600),
    formats: z.array(z.enum(SITE_FORMATS)),
    package_ids: z.array(z.string().uuid()).max(12),
  }).safeParse({
    ...Object.fromEntries(["headline", "about", "location_text", "seo_title", "seo_description", "imprint", "privacy", "qualifications", "focus_areas", "languages"].map((k) => [k, form.get(k) ?? ""])),
    formats: form.getAll("formats"), package_ids: form.getAll("package_ids"),
  });
  if (!parsed.success) return { error: "errors.validation" };
  const d = parsed.data;
  const qualifications = lines(d.qualifications, 20, 120).map((q) => q.replace(/[<>]/g, ""));
  const confirmed = form.get("confirm_qualifications") === "on";
  const supabase = await createClient();
  const { data: current } = await supabase.from("coach_sites").select("qualifications, qualifications_confirmed_at").eq("organization_id", membership.organizationId).maybeSingle();
  const unchanged = current && JSON.stringify(current.qualifications) === JSON.stringify(qualifications);
  const row = {
    organization_id: membership.organizationId,
    headline: d.headline, about: d.about, location_text: d.location_text, seo_title: d.seo_title, seo_description: d.seo_description,
    imprint: d.imprint, privacy: d.privacy, qualifications, focus_areas: lines(d.focus_areas, 12, 60), languages: lines(d.languages, 10, 40),
    formats: d.formats, package_ids: d.package_ids,
    qualifications_confirmed_at: qualifications.length === 0 ? null : confirmed ? new Date().toISOString() : unchanged ? current.qualifications_confirmed_at : null,
    show_prices: form.get("show_prices") === "on", show_application: form.get("show_application") === "on", show_contact: form.get("show_contact") === "on",
    show_results_seal: form.get("show_results_seal") === "on",
    show_success_gallery: form.get("show_success_gallery") === "on",
    waitlist_enabled: form.get("waitlist_enabled") === "on",
    waitlist_note: String(form.get("waitlist_note") ?? "").replace(/[<>]/g, "").trim().slice(0, 300) || null,
    noindex: form.get("noindex") === "on", published: form.get("published") === "on",
  };
  const { error } = await supabase.from("coach_sites").upsert(row, { onConflict: "organization_id" });
  if (error) return { error: error.message.includes("site_incomplete") ? "website.errors.incomplete" : "errors.generic" };
  await supabase.rpc("log_event", { p_org: membership.organizationId, p_action: row.published ? "website.published" : "website.saved", p_entity_type: "organization", p_entity_id: membership.organizationId });
  revalidatePath("/app/website");
  return { ok: true, message: row.published ? "website.savedPublished" : "website.savedDraft" };
}

const KIND = z.enum(["photo", "logo"]);

/** Bild hochladen: Inhalt prüfen, neu als WebP kodieren (Metadaten entfernt), im öffentlichen Bucket ablegen. */
/** Lead-Quiz der Website ein-/ausschalten und Texte pflegen (Anzeige öffentlich nur mit Tarif-Funktion crm). */
export async function saveLeadQuizAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership } = await requirePermission("organization.manage");
  const parsed = z.object({ headline: opt(120), intro: opt(600) }).safeParse({ headline: form.get("headline") ?? "", intro: form.get("intro") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("lead_quizzes").upsert({
    organization_id: membership.organizationId, enabled: form.get("enabled") === "on", headline: parsed.data.headline, intro: parsed.data.intro,
  }, { onConflict: "organization_id" });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/website");
  return { ok: true, message: "leadQuiz.settings.saved" };
}

export async function uploadSiteImageAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership } = await requirePermission("organization.manage");
  const kind = KIND.safeParse(form.get("kind"));
  const file = form.get("file");
  if (!kind.success || !(file instanceof File) || file.size === 0) return { error: "errors.validation" };
  if (file.size > 1_900_000) return { error: "website.errors.tooLarge" };
  const bytes = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffFile(bytes);
  if (!sniffed || sniffed.kind !== "image") return { error: "website.errors.imageType" };
  let webp: Buffer;
  try {
    const img = sharp(bytes, { failOn: "error", limitInputPixels: 40_000_000 }).rotate();
    webp = await (kind.data === "photo" ? img.resize(800, 800, { fit: "cover" }) : img.resize(600, 200, { fit: "inside", withoutEnlargement: true }))
      .webp({ quality: 85 }).toBuffer();
  } catch { return { error: "website.errors.imageType" }; }
  const org = membership.organizationId;
  const path = `${org}/${kind.data}-${crypto.randomUUID()}.webp`;
  const supabase = await createClient();
  const { error: upErr } = await supabase.storage.from("site-assets").upload(path, webp, { contentType: "image/webp", upsert: false });
  if (upErr) return { error: "errors.generic" };
  let old: string | null = null;
  if (kind.data === "photo") {
    const { data: cur } = await supabase.from("coach_sites").select("photo_path").eq("organization_id", org).maybeSingle();
    old = cur?.photo_path ?? null;
    const { error } = await supabase.from("coach_sites").upsert({ organization_id: org, photo_path: path }, { onConflict: "organization_id" });
    if (error) { await supabase.storage.from("site-assets").remove([path]); return { error: "errors.generic" }; }
  } else {
    const { data: cur } = await supabase.from("organizations").select("logo_path").eq("id", org).single();
    old = cur?.logo_path ?? null;
    const { error } = await supabase.from("organizations").update({ logo_path: path }).eq("id", org);
    if (error) { await supabase.storage.from("site-assets").remove([path]); return { error: "errors.generic" }; }
  }
  if (old) await supabase.storage.from("site-assets").remove([old]);
  revalidatePath("/app/website");
  // Logo erscheint auch in der Kunden-App (Business-Branding)
  if (kind.data === "logo") { revalidatePath("/app/branding"); revalidatePath("/kunde", "layout"); }
  return { ok: true, message: "website.imageSaved" };
}

export async function removeSiteImageAction(form: FormData) {
  if (await isDemoSession()) return;
  const { membership } = await requirePermission("organization.manage");
  const kind = KIND.safeParse(form.get("kind"));
  if (!kind.success) return;
  const org = membership.organizationId;
  const supabase = await createClient();
  if (kind.data === "photo") {
    const { data: cur } = await supabase.from("coach_sites").select("photo_path").eq("organization_id", org).maybeSingle();
    if (cur?.photo_path) { await supabase.from("coach_sites").update({ photo_path: null }).eq("organization_id", org); await supabase.storage.from("site-assets").remove([cur.photo_path]); }
  } else {
    const { data: cur } = await supabase.from("organizations").select("logo_path").eq("id", org).single();
    if (cur?.logo_path) { await supabase.from("organizations").update({ logo_path: null }).eq("id", org); await supabase.storage.from("site-assets").remove([cur.logo_path]); }
    revalidatePath("/app/branding"); revalidatePath("/kunde", "layout");
  }
  revalidatePath("/app/website");
}
