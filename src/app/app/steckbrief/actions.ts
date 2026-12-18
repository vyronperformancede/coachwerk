"use server";

import { demoBlocked, isDemoSession } from "@/server/demo";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { sniffFile } from "@/lib/files/sniff";
import { lines, SITE_FORMATS } from "@/lib/site";
import { LISTING_VIDEO_BUCKET, LISTING_VIDEO_MAX_BYTES, LISTING_VIDEO_PATH } from "@/lib/marketplace";
import type { ActionState } from "@/lib/action-state";
import type { Database } from "@/lib/supabase/database.types";

const opt = (max: number) => z.string().trim().max(max).transform((v) => (v ? v : null));

async function guard() {
  await requireFeature("marketplace");
  return (await requirePermission("organization.manage")).membership.organizationId;
}

type Db = Awaited<ReturnType<typeof createClient>>;
type ListingPatch = Omit<Database["public"]["Tables"]["coach_listings"]["Insert"], "organization_id">;

/**
 * Kein upsert: der BEFORE-INSERT-Trigger prüft die Pflichtangaben schon an der (unvollständigen) Einfügezeile,
 * bevor der Konflikt erkannt wird. Deshalb erst prüfen, ob der Steckbrief existiert, dann einfügen oder ändern.
 */
async function writeListing(supabase: Db, org: string, patch: ListingPatch) {
  const { data: cur } = await supabase.from("coach_listings").select("organization_id").eq("organization_id", org).maybeSingle();
  return cur
    ? supabase.from("coach_listings").update(patch).eq("organization_id", org)
    : supabase.from("coach_listings").insert({ organization_id: org, ...patch });
}

function listingError(message: string) {
  if (message.includes("listing_incomplete")) return "marketplace.listing.errors.incomplete";
  if (message.includes("plan_feature_missing")) return "marketplace.listing.errors.plan";
  return "errors.generic";
}

export async function saveListingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const org = await guard();
  const parsed = z.object({
    headline: opt(120), bio: opt(1500), location_text: opt(120),
    focus_areas: z.string().max(1000), languages: z.string().max(400),
    formats: z.array(z.enum(SITE_FORMATS)),
    open_slots: z.coerce.number().int().min(0).max(500),
    price_from: z.union([z.literal(""), z.coerce.number().int().min(0).max(5000)]),
  }).safeParse({
    headline: form.get("headline") ?? "", bio: form.get("bio") ?? "", location_text: form.get("location_text") ?? "",
    focus_areas: form.get("focus_areas") ?? "", languages: form.get("languages") ?? "",
    formats: form.getAll("formats"), open_slots: form.get("open_slots") ?? 0,
    price_from: String(form.get("price_from") ?? "").trim(),
  });
  if (!parsed.success) return { error: "errors.validation" };
  const d = parsed.data;
  const clean = (l: string[]) => l.map((x) => x.replace(/[<>]/g, ""));
  const row = {
    headline: d.headline, bio: d.bio, location_text: d.location_text,
    focus_areas: clean(lines(d.focus_areas, 8, 60)), languages: clean(lines(d.languages, 6, 40)),
    formats: d.formats, open_slots: d.open_slots, price_from: d.price_from === "" ? null : d.price_from, published: form.get("published") === "on",
  };
  const supabase = await createClient();
  const { error } = await writeListing(supabase, org, row);
  if (error) return { error: listingError(error.message) };
  const { data: after } = await supabase.from("coach_listings").select("review_status").eq("organization_id", org).single();
  await supabase.rpc("log_event", { p_org: org, p_action: "listing.saved", p_entity_type: "organization", p_entity_id: org });
  revalidatePath("/app/steckbrief");
  return { ok: true, message: after?.review_status === "pending" ? "marketplace.listing.savedPending" : "marketplace.listing.saved" };
}

/** Foto prüfen, als WebP neu kodieren (Metadaten entfernt) und im öffentlichen Bucket ablegen. */
export async function uploadListingPhotoAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const org = await guard();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "errors.validation" };
  if (file.size > 1_900_000) return { error: "marketplace.listing.errors.tooLarge" };
  const bytes = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffFile(bytes);
  if (!sniffed || sniffed.kind !== "image") return { error: "marketplace.listing.errors.type" };
  let webp: Buffer;
  try {
    webp = await sharp(bytes, { failOn: "error", limitInputPixels: 40_000_000 }).rotate().resize(800, 800, { fit: "cover" }).webp({ quality: 85 }).toBuffer();
  } catch { return { error: "marketplace.listing.errors.type" }; }
  const path = `${org}/listing-${crypto.randomUUID()}.webp`;
  const supabase = await createClient();
  const { error: upErr } = await supabase.storage.from("site-assets").upload(path, webp, { contentType: "image/webp", upsert: false });
  if (upErr) return { error: "errors.generic" };
  const { data: cur } = await supabase.from("coach_listings").select("photo_path").eq("organization_id", org).maybeSingle();
  const { error } = await writeListing(supabase, org, { photo_path: path });
  if (error) { await supabase.storage.from("site-assets").remove([path]); return { error: listingError(error.message) }; }
  if (cur?.photo_path) await supabase.storage.from("site-assets").remove([cur.photo_path]);
  revalidatePath("/app/steckbrief");
  return { ok: true, message: "marketplace.listing.photoSaved" };
}

/**
 * Nach dem direkten Upload (Browser → privater Bucket): Größe und Dateityp (Magic Bytes) prüfen, dann übernehmen.
 * Die Länge (max. 1 Minute) prüft der Browser vor dem Upload; zusätzlich sieht der Super-Admin das Video in der Prüfung.
 */
export async function confirmListingVideoAction(path: string): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const org = await guard();
  if (!LISTING_VIDEO_PATH.test(path) || !path.startsWith(`${org}/`)) return { error: "errors.validation" };
  const supabase = await createClient();
  const bucket = supabase.storage.from(LISTING_VIDEO_BUCKET);
  const fail = async (error: string) => { await bucket.remove([path]); return { error }; };
  const info = await bucket.info(path);
  if (info.error || !info.data || Number(info.data.size) > LISTING_VIDEO_MAX_BYTES) return fail("marketplace.listing.errors.upload");
  const signed = await bucket.createSignedUrl(path, 60);
  const head = signed.data ? await fetch(signed.data.signedUrl, { headers: { Range: "bytes=0-63" } }).catch(() => null) : null;
  if (!head || !head.ok) return fail("marketplace.listing.errors.upload");
  const sniffed = sniffFile(new Uint8Array(await head.arrayBuffer()).subarray(0, 64));
  if (!sniffed || sniffed.kind !== "video") return fail("marketplace.listing.errors.type");
  const { data: cur } = await supabase.from("coach_listings").select("video_path").eq("organization_id", org).maybeSingle();
  const { error } = await writeListing(supabase, org, { video_path: path });
  if (error) return fail(listingError(error.message));
  if (cur?.video_path && cur.video_path !== path) await bucket.remove([cur.video_path]);
  revalidatePath("/app/steckbrief");
  return { ok: true, message: "marketplace.listing.videoSaved" };
}

export async function removeListingVideoAction() {
  if (await isDemoSession()) return;
  const org = await guard();
  const supabase = await createClient();
  const { data: cur } = await supabase.from("coach_listings").select("video_path").eq("organization_id", org).maybeSingle();
  if (!cur?.video_path) return;
  const { error } = await supabase.from("coach_listings").update({ video_path: null }).eq("organization_id", org);
  if (!error) await supabase.storage.from(LISTING_VIDEO_BUCKET).remove([cur.video_path]);
  revalidatePath("/app/steckbrief");
}
