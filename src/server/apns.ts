import "server-only";
import { connect, type ClientHttp2Session } from "node:http2";
import { createSign } from "node:crypto";

/**
 * Apple Push Notification service (Token-Authentifizierung, HTTP/2). Ohne APNS_KEY_ID/APNS_KEY ist
 * der native Push aus. Der Schlüssel (.p8) liegt nur in den Vercel-Umgebungsvariablen.
 */
export function apnsConfig() {
  const keyId = process.env.APNS_KEY_ID ?? "";
  const key = (process.env.APNS_KEY ?? "").replace(/\\n/g, "\n").trim();
  const configured = /^[A-Z0-9]{10}$/.test(keyId) && key.includes("BEGIN PRIVATE KEY");
  return {
    configured, keyId, key,
    teamId: process.env.APNS_TEAM_ID || "9Q2D3H58Y6",
    topic: process.env.APNS_TOPIC || "de.vyronshop.ai1",
    host: process.env.APNS_HOST || "https://api.push.apple.com",
  };
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

let cached: { jwt: string; at: number } | null = null;
/** Provider-JWT (ES256); Apple erlaubt eine Erneuerung höchstens alle 20 Minuten, gültig bis 60 Minuten. */
function providerToken(cfg: ReturnType<typeof apnsConfig>) {
  if (cached && Date.now() - cached.at < 40 * 60_000) return cached.jwt;
  const head = b64url(JSON.stringify({ alg: "ES256", kid: cfg.keyId }));
  const body = b64url(JSON.stringify({ iss: cfg.teamId, iat: Math.floor(Date.now() / 1000) }));
  const sig = createSign("SHA256").update(`${head}.${body}`).sign({ key: cfg.key, dsaEncoding: "ieee-p1363" });
  cached = { jwt: `${head}.${body}.${b64url(sig)}`, at: Date.now() };
  return cached.jwt;
}

export type ApnsMessage = { title: string; body: string; url: string; tag: string };
export type ApnsResult = "ok" | "gone" | "error";

/** Eine HTTP/2-Verbindung pro Versandlauf; `close()` am Ende aufrufen. */
export function apnsSender() {
  const cfg = apnsConfig();
  if (!cfg.configured) return null;
  let session: ClientHttp2Session | null = null;
  const get = () => (session && !session.closed && !session.destroyed ? session : (session = connect(cfg.host)));

  async function send(token: string, msg: ApnsMessage): Promise<ApnsResult> {
    const payload = JSON.stringify({ aps: { alert: { title: msg.title, body: msg.body }, sound: "default", "thread-id": msg.tag }, url: msg.url });
    return new Promise<ApnsResult>((resolve) => {
      let req;
      try {
        req = get().request({
          ":method": "POST", ":path": `/3/device/${token}`,
          authorization: `bearer ${providerToken(cfg)}`, "apns-topic": cfg.topic, "apns-push-type": "alert",
          "apns-priority": "10", "apns-expiration": String(Math.floor(Date.now() / 1000) + 86_400), "apns-collapse-id": msg.tag.slice(0, 64),
          "content-type": "application/json",
        });
      } catch { resolve("error"); return; }
      let status = 0, data = "";
      const timer = setTimeout(() => { req.close(); resolve("error"); }, 10_000);
      req.on("response", (h) => { status = Number(h[":status"]); });
      req.setEncoding("utf8");
      req.on("data", (c: string) => { data += c; });
      req.on("end", () => {
        clearTimeout(timer);
        if (status === 200) return resolve("ok");
        let reason = "";
        try { reason = (JSON.parse(data) as { reason?: string }).reason ?? ""; } catch { /* leer */ }
        resolve(status === 410 || reason === "BadDeviceToken" || reason === "Unregistered" || reason === "DeviceTokenNotForTopic" ? "gone" : "error");
      });
      req.on("error", () => { clearTimeout(timer); resolve("error"); });
      req.end(payload);
    });
  }
  return { send, close: () => session?.close() };
}
