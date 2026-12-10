import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** API-Schlüssel, Webhook-Geheimnisse und Signaturen (nur serverseitig verwenden). */
export const API_SCOPES = ["clients:read", "clients:write", "appointments:read", "tasks:read", "tasks:write", "leads:read", "groups:read"] as const;
export type ApiScope = (typeof API_SCOPES)[number];
export const WEBHOOK_EVENTS = ["client.created", "client.updated", "appointment.created", "appointment.cancelled", "task.created", "task.completed", "lead.created"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
export type ApiMode = "live" | "test";

const ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
function randomAlnum(n: number) {
  // Rejection sampling: gleichverteilt über 62 Zeichen
  let out = "";
  while (out.length < n) {
    for (const b of randomBytes(n * 2)) { if (b < 248 && out.length < n) out += ALNUM[b % 62]; }
  }
  return out;
}

export function hashApiKey(key: string) {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/** Neuer Schlüssel: `vyr_<mode>_<8 Zeichen Kennung>_<40 Zeichen Geheimnis>`. Nur Präfix und Hash werden gespeichert. */
export function generateApiKey(mode: ApiMode) {
  const prefix = `vyr_${mode}_${randomAlnum(8)}`;
  const key = `${prefix}_${randomAlnum(40)}`;
  return { key, prefix, hash: hashApiKey(key) };
}

export const API_KEY_PATTERN = /^vyr_(live|test)_[A-Za-z0-9]{8}_[A-Za-z0-9]{40}$/;

export function generateWebhookSecret() {
  return `whsec_${randomAlnum(40)}`;
}

/** Signatur-Header: `t=<unix>,v1=<hex(HMAC-SHA256(secret, "<t>.<body>"))>` */
export function signWebhook(secret: string, body: string, timestamp = Math.floor(Date.now() / 1000)) {
  const v1 = createHmac("sha256", secret).update(`${timestamp}.${body}`, "utf8").digest("hex");
  return `t=${timestamp},v1=${v1}`;
}

/** Referenz-Prüfung für Empfänger (auch in der Doku beschrieben); Toleranz in Sekunden. */
export function verifyWebhook(secret: string, body: string, header: string, toleranceSec = 300, now = Math.floor(Date.now() / 1000)) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2) as [string, string]));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || !parts.v1 || Math.abs(now - t) > toleranceSec) return false;
  const expected = Buffer.from(signWebhook(secret, body, t).split("v1=")[1], "hex");
  const given = Buffer.from(parts.v1, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
