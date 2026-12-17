import { createHash, randomBytes } from "node:crypto";

/** Persönlicher Schlüssel für den Apple-Health-Kurzbefehl: `rcv_<43 Zeichen>`; gespeichert wird nur der SHA-256-Hash. */
export const RECOVERY_TOKEN_PATTERN = /^rcv_[A-Za-z0-9_-]{43}$/;

export function hashRecoveryToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function generateRecoveryToken() {
  const token = `rcv_${randomBytes(32).toString("base64url")}`;
  return { token, hash: hashRecoveryToken(token) };
}
