"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { demoBlocked, isDemoSession } from "@/server/demo";
import { loadOrgFeatures } from "@/server/billing";
import { sniffFile } from "@/lib/files/sniff";
import { normalizeDomain } from "@/lib/app-branding";
import { addAndCheckDomain, removeDomain } from "@/server/vercel-domains";
import { brand } from "@/config/brand";
import type { ActionState } from "@/lib/action-state";

/** Verwalter der Organisation mit Business-Funktion „branding“. */
async function requireBranding(): Promise<{ org: string } | ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership } = await requirePermission("organization.manage");
  if (!(await loadOrgFeatures(membership.organizationId)).has("branding")) return { error: "appBranding.errors.plan" };
  return { org: membership.organizationId };
}

const refresh = () => { revalidatePath("/app/branding"); revalidatePath("/kunde", "layout"); };

export async function saveAppBrandingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireBranding();
  if (!("org" in ctx)) return ctx;
  const parsed = z.object({
    app_name: z.string().trim().max(30).refine((v) => v === "" || v.length >= 2).transform((v) => v || null),
    accent_color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).or(z.literal("")).transform((v) => v || null),
  }).safeParse({ app_name: form.get("app_name") ?? "", accent_color: form.get("accent_color") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("organizations").update(parsed.data).eq("id", ctx.org);
  if (error) return { error: "errors.generic" };
  revalidatePath("/app", "layout");
  refresh();
  return { ok: true, message: "common.savedSuccess" };
}

/**
 * App-Icon: quadratisch zugeschnitten, auf dunklem Grund (iOS zeigt Transparenz schwarz), als PNG in
 * 180/192/512 px sowie Android-„maskable“ (Motiv auf 80 % verkleinert, Sicherheitsrand).
 */
export async function uploadAppIconAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireBranding();
  if (!("org" in ctx)) return ctx;
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "errors.validation" };
  if (file.size > 4_000_000) return { error: "appBranding.errors.tooLarge" };
  const bytes = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffFile(bytes);
  if (!sniffed || sniffed.kind !== "image") return { error: "website.errors.imageType" };
  const base = `${ctx.org}/appicon-${crypto.randomUUID()}`;
  let files: { path: string; data: Buffer }[];
  try {
    const square = await sharp(bytes, { failOn: "error", limitInputPixels: 40_000_000 }).rotate()
      .resize(512, 512, { fit: "cover" }).flatten({ background: brand.themeColor }).png().toBuffer();
    const sized = (s: number) => sharp(square).resize(s, s).png({ compressionLevel: 9 }).toBuffer();
    const inner = await sharp(square).resize(410, 410).toBuffer();
    const maskable = await sharp({ create: { width: 512, height: 512, channels: 3, background: brand.themeColor } })
      .composite([{ input: inner, gravity: "center" }]).png({ compressionLevel: 9 }).toBuffer();
    files = [
      { path: `${base}-180.png`, data: await sized(180) },
      { path: `${base}-192.png`, data: await sized(192) },
      { path: `${base}-512.png`, data: await sized(512) },
      { path: `${base}-maskable-512.png`, data: maskable },
    ];
  } catch { return { error: "website.errors.imageType" }; }
  const supabase = await createClient();
  for (const f of files) {
    const { error } = await supabase.storage.from("site-assets").upload(f.path, f.data, { contentType: "image/png", upsert: false });
    if (error) { await supabase.storage.from("site-assets").remove(files.map((x) => x.path)); return { error: "errors.generic" }; }
  }
  const { data: cur } = await supabase.from("organizations").select("app_icon_path").eq("id", ctx.org).single();
  const { error } = await supabase.from("organizations").update({ app_icon_path: base }).eq("id", ctx.org);
  if (error) { await supabase.storage.from("site-assets").remove(files.map((x) => x.path)); return { error: "errors.generic" }; }
  if (cur?.app_icon_path) await supabase.storage.from("site-assets").remove(iconFiles(cur.app_icon_path));
  refresh();
  return { ok: true, message: "appBranding.iconSaved" };
}

const iconFiles = (base: string) => [`${base}-180.png`, `${base}-192.png`, `${base}-512.png`, `${base}-maskable-512.png`];

export async function removeAppIconAction() {
  if (await isDemoSession()) return;
  const ctx = await requireBranding();
  if (!("org" in ctx)) return;
  const supabase = await createClient();
  const { data: cur } = await supabase.from("organizations").select("app_icon_path").eq("id", ctx.org).single();
  if (!cur?.app_icon_path) return;
  await supabase.from("organizations").update({ app_icon_path: null }).eq("id", ctx.org);
  await supabase.storage.from("site-assets").remove(iconFiles(cur.app_icon_path));
  refresh();
}

async function domainsEnabled() {
  const supabase = await createClient();
  return (await supabase.rpc("custom_domains_enabled")).data === true;
}

/** Eigene Domain eintragen bzw. ändern; danach direkt prüfen. */
export async function saveCustomDomainAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireBranding();
  if (!("org" in ctx)) return ctx;
  if (!(await domainsEnabled())) return { error: "appBranding.errors.domainsOff" };
  const domain = normalizeDomain(String(form.get("domain") ?? ""));
  if (!domain) return { error: "appBranding.errors.domainInvalid" };
  const supabase = await createClient();
  const { data: cur } = await supabase.from("organizations").select("custom_domain").eq("id", ctx.org).single();
  if (cur?.custom_domain !== domain) {
    const { error } = await supabase.from("organizations").update({ custom_domain: domain }).eq("id", ctx.org);
    if (error) return { error: error.code === "23505" ? "appBranding.errors.domainTaken" : "errors.generic" };
    if (cur?.custom_domain) await removeDomain(cur.custom_domain);
  }
  return finishCheck(ctx.org, domain);
}

/** Erneut prüfen, ob die DNS-Einträge stimmen. */
export async function checkCustomDomainAction(_prev: ActionState): Promise<ActionState> {
  void _prev;
  const ctx = await requireBranding();
  if (!("org" in ctx)) return ctx;
  if (!(await domainsEnabled())) return { error: "appBranding.errors.domainsOff" };
  const supabase = await createClient();
  const { data: cur } = await supabase.from("organizations").select("custom_domain").eq("id", ctx.org).single();
  if (!cur?.custom_domain) return { error: "errors.validation" };
  return finishCheck(ctx.org, cur.custom_domain);
}

async function finishCheck(org: string, domain: string): Promise<ActionState> {
  const result = await addAndCheckDomain(domain);
  refresh();
  if (result.state === "verified") {
    // Bestätigung ist geschützt: nur Systemprozess, und nur wenn die Domain inzwischen nicht geändert wurde
    const { error } = await createServiceClient().from("organizations").update({ custom_domain_verified_at: new Date().toISOString() })
      .eq("id", org).eq("custom_domain", domain);
    if (error) return { error: "errors.generic" };
    return { ok: true, message: "appBranding.domain.verified", data: { domain } };
  }
  if (result.state === "manual") return { ok: true, message: "appBranding.domain.manual", data: { domain } };
  if (result.state === "error") return { error: "appBranding.errors.domainCheck" };
  return { ok: true, message: "appBranding.domain.pending", data: { domain } };
}

export async function removeCustomDomainAction() {
  if (await isDemoSession()) return;
  const ctx = await requireBranding();
  if (!("org" in ctx)) return;
  const supabase = await createClient();
  const { data: cur } = await supabase.from("organizations").select("custom_domain").eq("id", ctx.org).single();
  if (!cur?.custom_domain) return;
  await supabase.from("organizations").update({ custom_domain: null }).eq("id", ctx.org);
  await removeDomain(cur.custom_domain);
  refresh();
}
