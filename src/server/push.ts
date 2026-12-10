import "server-only";
import webpush from "web-push";
import { createServiceClient } from "@/lib/supabase/server";
import { createTranslator, type MessageKey } from "@/i18n/translate";
import { de } from "@/i18n/messages/de";
import { en } from "@/i18n/messages/en";
import { brand } from "@/config/brand";

/**
 * Web-Push (VAPID). Ohne VAPID-Schlüssel ist Push deaktiviert – es wird nichts vorgetäuscht.
 * Schlüssel lokal erzeugen: `npx web-push generate-vapid-keys` (kostenlos, kein externer Dienst).
 */
export function pushConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY ?? "";
  const subject = process.env.VAPID_SUBJECT ?? "";
  const configured = /^[A-Za-z0-9_-]{80,100}$/.test(publicKey) && /^[A-Za-z0-9_-]{40,50}$/.test(privateKey) && /^(mailto:|https:\/\/)/.test(subject);
  return { configured, publicKey: configured ? publicKey : null };
}

let initialized = false;
function init() {
  if (!pushConfig().configured) return false;
  if (!initialized) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
    initialized = true;
  }
  return true;
}

interface ClaimedPush { id: string; user_id: string; category: string; link: string | null; locale: string; subscriptions: { id: string; endpoint: string; p256dh: string; auth: string }[] }

/** Generischer Push-Text: nur Kategorie, keine Namen, Inhalte oder Gesundheitsdaten. */
export function pushPayload(category: string, link: string | null, locale: string) {
  const t = createTranslator(locale === "en" ? en : de);
  return JSON.stringify({
    title: brand.productName,
    body: t(`push.categories.${category}` as MessageKey),
    url: link && link.startsWith("/") && !link.startsWith("//") ? link : "/",
    tag: `cw-${category}`,
  });
}

export async function sendPushOutbox(limit = 100) {
  if (!init()) return { sent: 0, failed: 0, skipped: true };
  const db = createServiceClient();
  const { data, error } = await db.rpc("claim_push_outbox", { p_limit: limit });
  if (error || !data) return { sent: 0, failed: 0, skipped: false };
  let sent = 0, failed = 0;
  for (const item of data as unknown as ClaimedPush[]) {
    const payload = pushPayload(item.category, item.link, item.locale);
    const gone: string[] = [], delivered: string[] = [];
    for (const s of item.subscriptions) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, urgency: "normal" });
        delivered.push(s.id);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(s.id);
      }
    }
    const ok = delivered.length > 0 || item.subscriptions.length === 0 || gone.length === item.subscriptions.length;
    await db.rpc("complete_push", { p_id: item.id, p_ok: ok, p_gone: gone, p_delivered: delivered });
    if (ok) sent++; else failed++;
  }
  return { sent, failed, skipped: false };
}
