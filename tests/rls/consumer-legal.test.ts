import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin } from "./helpers";

/**
 * Marktplatz Stufe 6: Selbst-Tracker stimmen bei der Registrierung den Nutzungsbedingungen (consumer_terms) zu,
 * Coaches weiterhin den AGB (terms). Nur synthetische Daten; der globale Schalter wird danach zurückgesetzt.
 */
let flagBefore = false;
const setFlag = (enabled: boolean) => admin().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled });

async function signupKinds(accountType: "self" | "coach") {
  const { data, error } = await admin().auth.admin.createUser({
    email: `legal-${accountType}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`, password: `T3st!${randomUUID()}`, email_confirm: true,
    user_metadata: { full_name: "Legal Tester", account_type: accountType, terms_accepted: true },
  });
  if (error) throw error;
  const { data: rows } = await admin().from("consent_records").select("granted, doc:consent_documents(kind, version)").eq("user_id", data.user.id);
  return (rows ?? []).map((r) => {
    const doc = (Array.isArray(r.doc) ? r.doc[0] : r.doc) as { kind: string; version: number } | null;
    return `${doc?.kind}:${doc?.version}:${r.granted}`;
  }).sort();
}

beforeAll(async () => {
  flagBefore = Boolean((await admin().from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled);
  await setFlag(true);
});
afterAll(async () => { await setFlag(flagBefore); });

describe("Rechtstexte für Selbst-Tracker", () => {
  it("Nutzungsbedingungen und Datenschutzerklärung v3 sind veröffentlicht", async () => {
    const { data } = await admin().from("consent_documents").select("kind, version, is_draft_legal, published_at").is("organization_id", null).in("kind", ["consumer_terms", "privacy"]);
    expect(data?.some((d) => d.kind === "consumer_terms" && d.version === 1 && d.published_at && !d.is_draft_legal)).toBe(true);
    expect(Math.max(...(data ?? []).filter((d) => d.kind === "privacy").map((d) => d.version))).toBeGreaterThanOrEqual(3);
  });

  it("Selbst-Tracker stimmen Nutzungsbedingungen statt AGB zu", async () => {
    const kinds = await signupKinds("self");
    expect(kinds.some((k) => k.startsWith("consumer_terms:1:true"))).toBe(true);
    expect(kinds.some((k) => k.startsWith("terms:"))).toBe(false);
    expect(kinds.some((k) => /^privacy:\d+:true$/.test(k))).toBe(true);
  });

  it("Coaches stimmen weiterhin den AGB zu", async () => {
    const kinds = await signupKinds("coach");
    expect(kinds.some((k) => k.startsWith("terms:"))).toBe(true);
    expect(kinds.some((k) => k.startsWith("consumer_terms:"))).toBe(false);
  });

  it("Bei ausgeschaltetem Schalter gilt die Registrierung als Coach (AGB)", async () => {
    await setFlag(false);
    try {
      const kinds = await signupKinds("self");
      expect(kinds.some((k) => k.startsWith("terms:"))).toBe(true);
      expect(kinds.some((k) => k.startsWith("consumer_terms:"))).toBe(false);
    } finally { await setFlag(true); }
  });
});
