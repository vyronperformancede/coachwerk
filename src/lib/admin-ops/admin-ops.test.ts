import { describe, expect, it } from "vitest";
import { evaluateWatch, planIncidents, statusBars } from "./system-watch";
import { deadlineState, privacyDeadline } from "./privacy-deadline";
import { scoreCoach, type CoachHealthRow } from "./coach-health";
import { parseTaxPeriod, recentMonths, taxCsv } from "./tax-export";
import { featurePaths } from "./feature-paths";

const now = new Date("2026-12-18T12:00:00Z");
const metrics = { lastJobAt: "2026-12-18T11:55:00Z", emailsFailed1h: 0, emailsStuck: 0, automationsFailed1h: 0, errors1h: 0 };
const ok = { database: "ok", auth: "ok" } as const;

describe("system watch", () => {
  it("is quiet when everything is fine", () => {
    expect(evaluateWatch({ metrics, health: ok, smtpConfigured: true, now })).toEqual([]);
  });
  it("flags database, late jobs, errors and emails", () => {
    const f = evaluateWatch({
      metrics: { ...metrics, lastJobAt: "2026-12-18T08:00:00Z", errors1h: 200, emailsStuck: 12 },
      health: { database: "down", auth: "ok" }, smtpConfigured: true, now,
    });
    expect(f.map((x) => [x.key, x.severity, x.isPublic])).toEqual([
      ["database", "down", true], ["jobs", "down", false], ["emails", "degraded", false], ["errors", "down", false],
    ]);
  });
  it("ignores stuck emails without SMTP", () => {
    expect(evaluateWatch({ metrics: { ...metrics, emailsStuck: 50 }, health: ok, smtpConfigured: false, now })).toEqual([]);
  });
  it("plans open, keep and resolve", () => {
    const p = planIncidents(
      [{ id: "a", check_key: "jobs", severity: "degraded" }, { id: "b", check_key: "errors", severity: "degraded" }],
      [{ key: "jobs", severity: "down", isPublic: false, detail: {} }, { key: "auth", severity: "degraded", isPublic: true, detail: {} }],
    );
    expect(p.open.map((x) => x.key)).toEqual(["auth"]);
    expect(p.keep).toEqual([{ id: "a", finding: expect.objectContaining({ key: "jobs" }), worse: true }]);
    expect(p.resolve).toEqual([{ id: "b", key: "errors" }]);
  });
  it("builds day bars and uptime", () => {
    const r = statusBars([{ component: "database", severity: "down", startedAt: "2026-12-17T10:00:00Z", resolvedAt: "2026-12-17T11:00:00Z" }], "database", 90, now);
    expect(r.days).toHaveLength(90);
    expect(r.days.find((d) => d.date === "2026-12-17")?.state).toBe("down");
    expect(r.days.at(-1)?.state).toBe("ok");
    expect(r.uptimePct).toBeCloseTo(99.95, 1);
  });
});

describe("privacy deadline", () => {
  it("adds one calendar month and clamps to month end", () => {
    expect(privacyDeadline("2026-01-31T10:00:00Z").toISOString().slice(0, 10)).toBe("2026-02-28");
    expect(privacyDeadline("2026-12-10T10:00:00Z").toISOString().slice(0, 10)).toBe("2027-01-10");
  });
  it("rates the remaining time", () => {
    expect(deadlineState("2026-12-10T12:00:00Z", "open", now).tone).toBe("ok");
    expect(deadlineState("2026-11-23T12:00:00Z", "open", now).tone).toBe("soon");
    expect(deadlineState("2026-11-19T12:00:00Z", "in_progress", now).tone).toBe("urgent");
    expect(deadlineState("2026-11-01T12:00:00Z", "open", now).tone).toBe("overdue");
    expect(deadlineState("2026-11-01T12:00:00Z", "completed", now).tone).toBe("done");
  });
});

describe("coach health", () => {
  const base: CoachHealthRow = {
    id: "o", name: "X", createdAt: "2026-10-01T00:00:00Z", plan: "starter", subscriptionStatus: "active",
    lastSignInAt: "2026-12-17T00:00:00Z", activeClients: 8, newClients30: 2, lostClients30: 0, staleReviews: 0, unanswered: 0, clientSessions14: 20,
  };
  it("rates an active coach as good", () => {
    expect(scoreCoach(base, now)).toEqual({ score: 100, level: "good", reasons: [] });
  });
  it("collects reasons for a struggling coach", () => {
    const r = scoreCoach({ ...base, lastSignInAt: "2026-11-20T00:00:00Z", staleReviews: 3, unanswered: 2, lostClients30: 4, newClients30: 0 }, now);
    expect(r.level).toBe("risk");
    expect(r.reasons.map((x) => x.key)).toEqual(["inactive", "losingClients", "staleReviews", "unanswered"]);
  });
  it("does not punish brand-new accounts for having no clients", () => {
    expect(scoreCoach({ ...base, createdAt: "2026-12-16T00:00:00Z", activeClients: 0, clientSessions14: 0 }, now).reasons).toEqual([]);
  });
});

describe("tax export", () => {
  it("writes a German CSV with total and formula guard", () => {
    const csv = taxCsv([
      { paidAt: "2026-12-15T08:08:30", number: "A-1", stripeId: "in_1", customer: "=Studio; Nord", kind: "coach", amountCents: 4999, currency: "EUR", periodStart: "2026-12-15", periodEnd: "2027-01-15" },
      { paidAt: "2026-12-16T08:00:00", number: null, stripeId: "in_2", customer: "Max", kind: "personal", amountCents: 999, currency: "EUR", periodStart: null, periodEnd: null },
    ], ["Datum", "Nr", "Stripe", "Kunde", "Art", "Betrag", "Währung", "Von", "Bis"], (k) => k === "coach" ? "Coach" : "Selbst", "Summe");
    expect(csv.startsWith("\uFEFFDatum;")).toBe(true);
    expect(csv).toContain("15.12.2026;A-1;in_1;\"'=Studio; Nord\";Coach;49,99;EUR;15.12.2026;15.01.2027");
    expect(csv).toContain(";;;Summe;;59,98;EUR;;");
  });
  it("validates periods", () => {
    expect(parseTaxPeriod("2026-12", now)).toBe("2026-12");
    expect(parseTaxPeriod("2026", now)).toBe("2026");
    expect(parseTaxPeriod("2027-01", now)).toBeNull();
    expect(parseTaxPeriod("2026-13", now)).toBeNull();
    expect(parseTaxPeriod("x", now)).toBeNull();
    expect(recentMonths(now, 3)).toEqual(["2026-12", "2026-11", "2026-10"]);
  });
});

describe("feature paths", () => {
  it("computes lift against the baseline", () => {
    const r = featurePaths({ total: 20, paying: 4, paid: 5, modules: [
      { module: "checkins", orgs: 10, paying: 4, paid: 5 }, { module: "community", orgs: 2, paying: 0, paid: 0 },
    ] });
    expect(r.baseline).toBe(0.25);
    expect(r.rows[0]).toMatchObject({ module: "checkins", lift: 2, enough: true });
    expect(r.rows[1]).toMatchObject({ module: "community", lift: null, enough: false });
  });
});

import { planView } from "./plan-view";

describe("plan view", () => {
  const plans = [{ key: "starter", name: "Starter", features: ["core"], sort: 1 }, { key: "pro", name: "Professional", features: ["core", "nutrition", "crm"], sort: 2 }];
  it("marks included, locked and switched-off items for coaches", () => {
    const v = planView("coach", new Set(["core"]), plans, new Set());
    expect(v.find((x) => x.item.href === "/app/ernaehrung")).toMatchObject({ state: "locked", planName: "Professional" });
    expect(v.find((x) => x.item.href === "/app/kunden")?.state).toBe("included");
    expect(v.find((x) => x.item.href === "/app/empfehlen")?.state).toBe("flagOff");
    expect(v.find((x) => x.item.href === "/app/branding")?.state).toBe("unavailable");
  });
  it("shows only personal items for self-trackers", () => {
    const v = planView("self", new Set(["self_tracking"]), [], new Set());
    expect(v.every((x) => x.item.personal)).toBe(true);
    expect(v.some((x) => x.item.href === "/kunde/coach-finden")).toBe(true);
  });
});
