import { createHash, randomBytes } from "node:crypto";

/** Widget-Schlüssel der iPhone-App: `wgt_<43 Zeichen>`; gespeichert wird nur der SHA-256-Hash. */
export const WIDGET_TOKEN_PATTERN = /^wgt_[A-Za-z0-9_-]{43}$/;

export function hashWidgetToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function generateWidgetToken() {
  const token = `wgt_${randomBytes(32).toString("base64url")}`;
  return { token, hash: hashWidgetToken(token) };
}
