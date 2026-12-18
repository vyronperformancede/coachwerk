import { describe, expect, it } from "vitest";
import { newsletterMonth, newsletterTitles, nextNewsletter } from "./newsletter";

describe("newsletterMonth", () => {
  it("wartet am 1. bis 9 Uhr Berliner Zeit", () => {
    expect(newsletterMonth(new Date("2027-01-01T07:59:00Z"))).toBeNull(); // 08:59 Berlin
    expect(newsletterMonth(new Date("2027-01-01T08:00:00Z"))).toBe("2026-12"); // 09:00 Berlin
  });
  it("holt bis zum 7. nach, danach nicht mehr", () => {
    expect(newsletterMonth(new Date("2027-03-07T12:00:00Z"))).toBe("2027-02");
    expect(newsletterMonth(new Date("2027-03-08T12:00:00Z"))).toBeNull();
    expect(newsletterMonth(new Date("2026-12-18T12:00:00Z"))).toBeNull();
  });
});

describe("nextNewsletter", () => {
  it("liefert den laufenden Monat und den 1. des Folgemonats", () => {
    expect(nextNewsletter(new Date("2026-12-18T12:00:00Z"))).toEqual({ month: "2026-12", sendDate: "2027-01-01" });
  });
});

describe("newsletterTitles", () => {
  it("entfernt Dubletten und kürzt auf 15", () => {
    const titles = Array.from({ length: 20 }, (_, i) => `T${i}`).concat("T1");
    const r = newsletterTitles(titles);
    expect(r.shown).toHaveLength(15);
    expect(r.more).toBe(5);
  });
});
