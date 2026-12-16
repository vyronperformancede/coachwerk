import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { appIconUrl, BRAND_ORG_HEADER, parseAppBranding, type AppBranding } from "@/lib/app-branding";

/** Branding einer Organisation (null ohne Business-Funktion „branding“, für persönliche Bereiche oder inaktive Organisationen). */
export const loadAppBranding = cache(async (orgId: string): Promise<AppBranding | null> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("app_branding", { p_org: orgId });
  return parseAppBranding(data);
});

/** Branding der Coach-Domain, über die die Anfrage kommt (setzt nur der Proxy). */
export const loadHostBranding = cache(async (): Promise<AppBranding | null> => {
  const org = (await headers()).get(BRAND_ORG_HEADER);
  if (!org || !/^[0-9a-f-]{36}$/.test(org)) return null;
  return loadAppBranding(org);
});

/** Metadaten für Kunden-App/Anmeldung im Coach-Branding: Tab-Titel, Startbildschirm-Name, Icons, Web-App-Manifest. */
export function brandedMetadata(b: AppBranding): Metadata {
  const icons: Metadata["icons"] = b.iconPath
    ? { icon: [{ url: appIconUrl(b.iconPath, 192), sizes: "192x192", type: "image/png" }], apple: { url: appIconUrl(b.iconPath, 180), sizes: "180x180" } }
    : undefined;
  return {
    title: { default: b.appName, template: `%s · ${b.appName}` },
    applicationName: b.appName,
    manifest: `/api/app-branding/${b.orgId}/manifest`,
    appleWebApp: { capable: true, title: b.appName, statusBarStyle: "black-translucent" },
    ...(icons ? { icons } : {}),
  };
}
