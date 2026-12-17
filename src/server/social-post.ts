import "server-only";
import sharp from "sharp";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { getProfile } from "@/server/auth";
import { loadEntitlements } from "@/server/billing";
import { loadOrgTz } from "@/server/calendar";
import { BUCKET } from "@/server/files";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { toDisplay, type UnitSystem } from "@/lib/progress/series";
import { weightChange } from "@/lib/progress/share-card";
import type { SocialAvailability, SocialConsent } from "@/lib/social-post";

export interface SocialPhoto { id: string; file_id: string; view: string; date: string }
export interface SocialPr { exerciseId: string; name_de: string; name_en: string | null; name_tr: string | null; weight: number; reps: number | null; date: string }

export interface SocialData {
  consent: (SocialConsent & { consent_at: string | null; requested_at: string | null; name_mode: string | null }) | null;
  client: { id: string; firstName: string; linked: boolean };
  org: { id: string; name: string; accent: string | null; logoPath: string | null; siteUrl: string | null; whiteLabel: boolean };
  from: string;
  to: string;
  photos: SocialPhoto[];
  weight: { points: { date: string; value: number }[]; change: number | null; unit: "kg" | "lb" };
  prs: SocialPr[];
  workouts: number;
  availability: SocialAvailability;
}

/**
 * Daten für den Erfolgspost eines Kunden – nur, was der Kunde freigegeben hat, immer serverseitig über
 * die Rechte der angemeldeten Person (RLS: Kundenzugriff + Fortschritt ansehen). `null` = kein Zugriff.
 */
export async function loadSocialData(clientId: string, opts: { from?: string; orgId: string }): Promise<SocialData | null> {
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, first_name, user_id, coaching_start, created_at, organization_id").eq("id", clientId).maybeSingle();
  if (!client || client.organization_id !== opts.orgId) return null;
  const tz = await loadOrgTz(opts.orgId);
  const to = isoDateInTz(new Date(requestTime()), tz);
  const [{ data: consentRow }, { data: org }, { data: site }, ent, profile, { data: settings }] = await Promise.all([
    supabase.from("client_social_consents").select("status, allow_photos, allow_weight, allow_strength, allow_training, quote, display_name, name_mode, consent_at, requested_at")
      .eq("client_id", clientId).maybeSingle(),
    supabase.from("organizations").select("id, name, slug, accent_color, logo_path").eq("id", opts.orgId).single(),
    supabase.from("coach_sites").select("published").eq("organization_id", opts.orgId).maybeSingle(),
    loadEntitlements(opts.orgId),
    getProfile(),
    supabase.from("client_nutrition_settings").select("hide_body_weight").eq("client_id", clientId).maybeSingle(),
  ]);
  const consent = consentRow ?? null;
  const granted = consent?.status === "granted";
  const coachingStart = client.coaching_start ?? isoDateInTz(new Date(client.created_at), tz);

  const allowPhotos = granted && consent!.allow_photos;
  const { data: photoRows } = allowPhotos
    ? await supabase.from("progress_photos").select("id, file_id, view, taken_on").eq("client_id", clientId)
      .not("publication_consent_at", "is", null).order("taken_on").limit(200)
    : { data: [] };
  const photos = (photoRows ?? []).map((p) => ({ id: p.id, file_id: p.file_id, view: p.view, date: p.taken_on }));

  // Zeitraum: gewählter Start, sonst Coaching-Beginn bzw. erstes freigegebenes Foto (das frühere)
  const defaultFrom = photos.length && photos[0].date < coachingStart ? photos[0].date : coachingStart;
  const from = opts.from && opts.from <= to ? opts.from : defaultFrom;

  const allowWeight = granted && consent!.allow_weight && !settings?.hide_body_weight;
  const [{ data: wBefore }, { data: wIn }, { data: prRows }, { count: workoutCount }] = await Promise.all([
    allowWeight
      ? supabase.from("body_measurements").select("measured_on, value").eq("client_id", clientId).eq("metric_key", "weight").lte("measured_on", from).order("measured_on", { ascending: false }).limit(1)
      : Promise.resolve({ data: [] as { measured_on: string; value: number }[] }),
    allowWeight
      ? supabase.from("body_measurements").select("measured_on, value").eq("client_id", clientId).eq("metric_key", "weight").gt("measured_on", from).lte("measured_on", to).order("measured_on").limit(2000)
      : Promise.resolve({ data: [] as { measured_on: string; value: number }[] }),
    granted && consent!.allow_strength
      ? supabase.from("personal_records").select("exercise_id, weight_kg, reps, value, achieved_at, exercises(name_de, name_en, name_tr)").eq("client_id", clientId)
        .eq("kind", "max_weight").gte("achieved_at", `${from}T00:00:00Z`).order("value", { ascending: false }).limit(3)
      : Promise.resolve({ data: [] }),
    granted && consent!.allow_training
      ? supabase.from("workout_sessions").select("id", { count: "exact", head: true }).eq("client_id", clientId).eq("status", "completed").gte("finished_at", `${from}T00:00:00Z`)
      : Promise.resolve({ count: 0 }),
  ]);

  const unitSystem = (profile?.unit_system as UnitSystem) ?? "metric";
  const raw = [...(wBefore ?? []), ...(wIn ?? [])].map((w) => ({ date: w.measured_on, value: Number(w.value) }));
  const points = raw.map((p) => ({ date: p.date, value: Math.round(toDisplay(p.value, "mass", unitSystem) * 10) / 10 }));
  const change = weightChange(points, from, to);
  const prs: SocialPr[] = ((prRows ?? []) as unknown as { exercise_id: string; weight_kg: number | null; reps: number | null; value: number; achieved_at: string; exercises: { name_de: string; name_en: string | null; name_tr: string | null } | null }[])
    .filter((r) => r.exercises)
    .map((r) => ({
      exerciseId: r.exercise_id, name_de: r.exercises!.name_de, name_en: r.exercises!.name_en, name_tr: r.exercises!.name_tr,
      weight: Math.round(toDisplay(Number(r.weight_kg ?? r.value), "mass", unitSystem) * 10) / 10, reps: r.reps, date: r.achieved_at.slice(0, 10),
    }));
  const workouts = workoutCount ?? 0;
  const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return {
    consent: consent ? { ...consent } : null,
    client: { id: client.id, firstName: client.first_name, linked: Boolean(client.user_id) },
    org: {
      id: opts.orgId, name: org?.name ?? "", accent: org?.accent_color ?? null, logoPath: org?.logo_path ?? null,
      siteUrl: site?.published && org?.slug ? `${base}/coach/${org.slug}` : null,
      whiteLabel: Boolean(ent?.features.includes("branding")),
    },
    from, to, photos,
    weight: { points: change === null ? [] : points, change: change === 0 ? null : change, unit: unitSystem === "imperial" ? "lb" : "kg" },
    prs, workouts,
    availability: { photos: photos.length, weightPoints: change === null ? 0 : points.length, prs: prs.length, workouts },
  };
}

/** Bild zugeschnitten als JPEG-Daten-URL für Satori (WebP/HEIC-taugliche Umwandlung über sharp). `null`, wenn nicht ladbar. */
async function toDataUrl(bytes: ArrayBuffer, opts: { width: number; height: number }): Promise<string | null> {
  try {
    const out = await sharp(Buffer.from(bytes)).rotate().resize(opts.width, opts.height, { fit: "cover", position: "attention" }).jpeg({ quality: 86 }).toBuffer();
    return `data:image/jpeg;base64,${out.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Freigegebenes Fortschrittsbild (über die Rechte der angemeldeten Person) zugeschnitten laden. */
export async function loadPhotoDataUrl(fileId: string, width: number, height: number): Promise<string | null> {
  const supabase = await createClient();
  const { data: file } = await supabase.from("files").select("path, status").eq("id", fileId).maybeSingle();
  if (!file || file.status !== "ready") return null;
  const { data } = await supabase.storage.from(BUCKET).download(file.path);
  return data ? toDataUrl(await data.arrayBuffer(), { width, height }) : null;
}

/** Logo des Coaches (öffentliches Website-Logo) als PNG-Daten-URL mit Seitenverhältnis. */
export async function loadLogoDataUrl(path: string | null): Promise<{ src: string; ratio: number } | null> {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("site-assets").download(path);
  if (!data) return null;
  try {
    const { data: out, info } = await sharp(Buffer.from(await data.arrayBuffer())).resize({ height: 240, withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
    return { src: `data:image/png;base64,${out.toString("base64")}`, ratio: info.width / Math.max(1, info.height) };
  } catch {
    return null;
  }
}
