import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface PublicSite {
  slug: string; name: string; accent_color: string | null; logo_path: string | null; legal_name: string | null; city: string | null; currency: string;
  headline: string | null; about: string | null; qualifications: string[]; focus_areas: string[]; languages: string[]; formats: string[];
  location_text: string | null; photo_path: string | null; show_prices: boolean; show_contact: boolean;
  seo_title: string | null; seo_description: string | null; noindex: boolean; imprint: string | null; privacy: string | null;
  packages: { id: string; name: string; description: string | null; billing: string; price_cents: number | null; currency: string; duration_months: number | null; bookable?: boolean }[];
  forms: { slug: string; title: string; booking: boolean }[];
  draft?: boolean;
}

/**
 * Veröffentlichte Coach-Website laden. Unveröffentlicht sieht nur das eigene Team eine Vorschau (RLS),
 * die nie indexiert wird.
 */
export const loadSite = cache(async (slug: string): Promise<PublicSite | null> => {
  const supabase = await createClient();
  // Datenbankfehler werfen (Fehlerseite, 5xx) statt „nicht gefunden“ – sonst liefert eine öffentliche Seite unter Last 404.
  const { data, error } = await supabase.rpc("public_coach_site", { p_slug: slug });
  if (error) throw new Error("coach_site_unavailable");
  if (data) return data as unknown as PublicSite;
  const { data: org, error: orgError } = await supabase.from("organizations").select("id, slug, name, accent_color, logo_path, legal_name, city, currency").eq("slug", slug).maybeSingle();
  if (orgError) throw new Error("coach_site_unavailable");
  if (!org) return null;
  const { data: s, error: siteError } = await supabase.from("coach_sites").select("*").eq("organization_id", org.id).maybeSingle();
  if (siteError) throw new Error("coach_site_unavailable");
  if (!s) return null;
  const [{ data: packages }, { data: forms }] = await Promise.all([
    s.package_ids.length ? supabase.from("coaching_packages").select("id, name, description, billing, price_cents, currency, duration_months").in("id", s.package_ids).eq("is_active", true) : Promise.resolve({ data: [] }),
    s.show_application ? supabase.from("lead_forms").select("slug, title, booking_type_id").eq("organization_id", org.id).eq("is_active", true) : Promise.resolve({ data: [] }),
  ]);
  return {
    ...org, ...s, noindex: true, draft: true,
    packages: (packages ?? []).map((k) => ({ ...k, price_cents: s.show_prices ? k.price_cents : null })),
    forms: (forms ?? []).map((f) => ({ slug: f.slug, title: f.title, booking: !!f.booking_type_id })),
  } as PublicSite;
});

/** Veröffentlichte Erfolgsgeschichten einer veröffentlichten Coach-Website (Anzeigename und Text). */
export const loadSiteTestimonials = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_coach_testimonials", { p_slug: slug });
  return (data ?? []) as { display_name: string | null; body: string; published_at: string }[];
});

/**
 * Lead-Quiz einer Coach-Website. Öffentlich nur bei veröffentlichter Seite, aktivem Quiz und Tarif mit CRM;
 * unveröffentlicht sieht das eigene Team eine Vorschau (RLS auf lead_quizzes).
 */
export const loadSiteQuiz = cache(async (slug: string, site: PublicSite): Promise<{ headline: string | null; intro: string | null } | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_lead_quiz", { p_slug: slug });
  if (error) throw new Error("coach_site_unavailable");
  if (data) return data as unknown as { headline: string | null; intro: string | null };
  if (!site.draft) return null;
  const { data: org } = await supabase.from("organizations").select("id").eq("slug", slug).maybeSingle();
  if (!org) return null;
  const { data: q } = await supabase.from("lead_quizzes").select("enabled, headline, intro").eq("organization_id", org.id).maybeSingle();
  return q?.enabled ? { headline: q.headline, intro: q.intro } : null;
});

export interface ResultsSeal { clients: number; avg_kg_12w: number | null; checkin_rate: number | null }

/** N17: Ergebnis-Siegel (nur Aggregat, nur wenn eingeschaltet und genug Daten). */
export const loadResultsSeal = cache(async (slug: string): Promise<ResultsSeal | null> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_results_seal", { p_slug: slug });
  const s = data as unknown as ResultsSeal | null;
  return s && (s.avg_kg_12w != null || s.checkin_rate != null) ? s : null;
});

export interface GalleryEntry { name?: string; quote?: string; kg?: number; weeks?: number; workouts?: number }
export interface SiteExtras { waitlist: boolean; waitlist_note: string | null; waitlist_count: number | null; gallery: GalleryEntry[] }

/** R3b: Warteliste und Erfolgs-Galerie der veröffentlichten Website (Galerie nur mit Website-Freigabe der Kunden). */
export const loadSiteExtras = cache(async (slug: string): Promise<SiteExtras | null> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_site_extras", { p_slug: slug });
  return (data as unknown as SiteExtras | null) ?? null;
});
