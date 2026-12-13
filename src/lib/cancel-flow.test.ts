import { describe, expect, it } from "vitest";
import { cancelInputSchema, cancelOptions, pauseEnd, type CancelState } from "./cancel-flow";

const base: CancelState = { status: "active", interval: "month", cancelAtPeriodEnd: false, pauseUntil: null, retentionUsed: false, hasStripe: true, manualGrant: false };

describe("Kündigen mit Rückhol-Angebot", () => {
  it("laufendes Monatsabo: kündigen, pausieren und Rabatt möglich", () => {
    expect(cancelOptions(base)).toEqual({ canCancel: true, canPause: true, canDiscount: true, canResume: false });
  });
  it("Rabatt nur einmal und nur bei Monatsabos; Testphase nur kündigen", () => {
    expect(cancelOptions({ ...base, retentionUsed: true }).canDiscount).toBe(false);
    expect(cancelOptions({ ...base, interval: "year" }).canDiscount).toBe(false);
    expect(cancelOptions({ ...base, status: "trialing" })).toEqual({ canCancel: true, canPause: false, canDiscount: false, canResume: false });
  });
  it("bereits gekündigt oder manuell vergeben: nichts anzubieten", () => {
    expect(cancelOptions({ ...base, cancelAtPeriodEnd: true })).toEqual({ canCancel: false, canPause: false, canDiscount: false, canResume: false });
    expect(cancelOptions({ ...base, manualGrant: true }).canCancel).toBe(false);
    expect(cancelOptions({ ...base, hasStripe: false }).canCancel).toBe(false);
  });
  it("pausiert: fortsetzen und kündigen möglich", () => {
    expect(cancelOptions({ ...base, status: "paused", pauseUntil: "2027-02-01T00:00:00Z" })).toEqual({ canCancel: true, canPause: false, canDiscount: false, canResume: true });
  });
  it("Pausenende begrenzt das Monatsende", () => {
    expect(pauseEnd(new Date("2027-01-31T10:00:00Z"), 1).toISOString().slice(0, 10)).toBe("2027-02-28");
    expect(pauseEnd(new Date("2026-12-13T10:00:00Z"), 3).toISOString().slice(0, 10)).toBe("2027-03-13");
  });
  it("Grund optional, Kommentar ohne spitze Klammern", () => {
    expect(cancelInputSchema.parse({ reason: "quatsch", comment: " <b>zu teuer</b> " })).toEqual({ reason: undefined, comment: "bzu teuer/b" });
    expect(cancelInputSchema.parse({ reason: "not_using", comment: "" })).toEqual({ reason: "not_using", comment: undefined });
  });
});
