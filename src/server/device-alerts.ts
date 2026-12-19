import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { createTranslator } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { toLocale } from "@/i18n/config";
import { publicEnv } from "@/lib/env";
import { brand } from "@/config/brand";
import { deviceText } from "@/lib/security/device-text";

/**
 * Systemjob: Hinweis-Mail, wenn sich jemand auf einem neuen Gerät angemeldet hat.
 * Betreff generisch, im Text nur Zeitpunkt sowie Browser/System (keine IP-Adresse, kein Ort).
 */
export async function sendDeviceAlerts() {
  const db = createServiceClient();
  const { data, error } = await db.rpc("claim_device_alerts", { p_limit: 100 });
  if (error) return "error";
  if (!data?.length) return 0;
  const ids = Array.from(new Set(data.map((d) => d.user_id)));
  const { data: profiles } = await db.from("profiles").select("id, locale").in("id", ids);
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  let queued = 0;
  for (const d of data) {
    const locale = toLocale(profiles?.find((p) => p.id === d.user_id)?.locale);
    const t = createTranslator(messagesFor(locale));
    const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(d.first_seen));
    const body = t("emails.device.body", {
      product: brand.productName, when, device: deviceText(t, d), link: `${site}/sicherheit#geraete`,
    });
    const { error: e } = await db.from("email_outbox").insert({
      to_user_id: d.user_id, locale, subject_key: "emails.device.subject", subject_params: { product: brand.productName }, body,
    });
    if (!e) queued++;
  }
  return queued;
}
