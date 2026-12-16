import { describe, expect, it } from "vitest";
import { accentOrGold, availableSlides, curvePath, hashtagFrom, parseSocialQuery, signed, slideFileName, weeksBetween, type SocialConsent } from "./social-post";
import { alphaAt, REEL_SECONDS_PER_SLIDE, zoomAt } from "./social-post-reel";

const consent = (over: Partial<SocialConsent> = {}): SocialConsent => ({
  status: "granted", allow_photos: false, allow_weight: false, allow_strength: false, allow_training: false, quote: null, display_name: "Lena M.", ...over,
});
const data = { photos: 0, weightPoints: 0, prs: 0, workouts: 0 };

describe("availableSlides", () => {
  it("ohne erteilte Freigabe keine Folien", () => {
    expect(availableSlides(null, data)).toEqual([]);
    expect(availableSlides(consent({ status: "requested", allow_weight: true }), { ...data, weightPoints: 5 })).toEqual([]);
  });
  it("nur freigegebene Angaben mit ausreichenden Daten", () => {
    expect(availableSlides(consent({ allow_photos: true }), { ...data, photos: 1 })).toEqual(["cover"]);
    expect(availableSlides(consent({ allow_photos: true }), { ...data, photos: 2 })).toEqual(["cover", "beforeAfter"]);
    expect(availableSlides(consent({ allow_weight: false }), { ...data, weightPoints: 9 })).toEqual(["cover"]);
    expect(availableSlides(consent({ allow_weight: true }), { ...data, weightPoints: 2 })).toEqual(["cover", "numbers"]);
    expect(availableSlides(consent({ allow_weight: true, quote: "Danke!" }), { ...data, weightPoints: 3 })).toEqual(["cover", "numbers", "curve", "quote"]);
    expect(availableSlides(consent({ allow_strength: true }), { ...data, prs: 1 })).toEqual(["cover", "numbers"]);
  });
});

describe("parseSocialQuery", () => {
  it("verwirft Unbekanntes und setzt sichere Vorgaben", () => {
    const q = parseSocialQuery(new URLSearchParams("f=x&slide=evil&before=1&from=2026-1-1&lang=fr"));
    expect(q).toEqual({ f: "post", slide: "cover", before: undefined, after: undefined, from: undefined, lang: undefined, name: true });
  });
  it("übernimmt gültige Werte; Name nur ausblendbar", () => {
    const id = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
    const q = parseSocialQuery(new URLSearchParams(`f=story&slide=curve&before=${id}&from=2026-03-01&lang=tr&name=0`));
    expect(q).toMatchObject({ f: "story", slide: "curve", before: id, from: "2026-03-01", lang: "tr", name: false });
  });
});

describe("curvePath", () => {
  it("braucht mindestens zwei Punkte", () => {
    expect(curvePath([{ date: "2026-01-01", value: 80 }], 100, 50)).toBeNull();
  });
  it("bildet zeitliche Abstände und Wertebereich ab", () => {
    const p = curvePath([{ date: "2026-01-11", value: 70 }, { date: "2026-01-01", value: 80 }, { date: "2026-01-03", value: 78 }], 100, 50, 0)!;
    expect(p.first).toEqual([0, 0]);
    expect(p.last).toEqual([100, 50]);
    expect(p.line).toBe("M0 0 L20 10 L100 50");
    expect(p.area.endsWith("L100 50 L0 50 Z")).toBe(true);
  });
  it("flache Kurve mittig", () => {
    expect(curvePath([{ date: "2026-01-01", value: 70 }, { date: "2026-01-02", value: 70 }], 100, 50)!.line).toBe("M0 25 L100 25");
  });
});

describe("Hilfsfunktionen", () => {
  it("Wochen, Vorzeichen, Farbe, Hashtag, Dateiname", () => {
    expect(weeksBetween("2026-01-01", "2026-03-26")).toBe(12);
    expect(weeksBetween("2026-01-01", "2026-01-02")).toBe(1);
    expect(signed(-8.44, "kg", "de-DE")).toBe("−8,4 kg");
    expect(signed(2, "kg", "en-GB")).toBe("+2 kg");
    expect(accentOrGold("#12ab9F", "#CFAE5A")).toBe("#12ab9F");
    expect(accentOrGold("red;x", "#CFAE5A")).toBe("#CFAE5A");
    expect(hashtagFrom("Fit mit Jörg & Co.")).toBe("#FitmitJorgCo");
    expect(hashtagFrom("!")).toBeNull();
    expect(slideFileName(0, "cover", "post")).toBe("erfolgspost-1-cover-post.png");
  });
  it("Reel: Zoom und Überblendung", () => {
    expect(zoomAt(0)).toBe(1);
    expect(zoomAt(2)).toBeCloseTo(1.06);
    expect(alphaAt(0, true, false)).toBe(1);
    expect(alphaAt(0.25, false, false)).toBeCloseTo(0.5);
    expect(alphaAt(REEL_SECONDS_PER_SLIDE - 0.1, false, true)).toBe(1);
    expect(alphaAt(REEL_SECONDS_PER_SLIDE - 0.25, false, false)).toBeCloseTo(0.5);
  });
});
