import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadEntitlements } from "@/server/billing";
import { publicEnv } from "@/lib/env";

/** Branding für Tipp-Karten: Name, Akzentfarbe, Logo, veröffentlichte Coach-Website. */
export async function loadTipBranding(orgId: string) {
  const supabase = await createClient();
  const [{ data: org }, { data: site }, ent] = await Promise.all([
    supabase.from("organizations").select("name, slug, accent_color, logo_path").eq("id", orgId).single(),
    supabase.from("coach_sites").select("published").eq("organization_id", orgId).maybeSingle(),
    loadEntitlements(orgId),
  ]);
  const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return {
    name: org?.name ?? "", accent: org?.accent_color ?? null, logoPath: org?.logo_path ?? null,
    siteUrl: site?.published && org?.slug ? `${base}/coach/${org.slug}` : null,
    whiteLabel: Boolean(ent?.features.includes("branding")),
  };
}
