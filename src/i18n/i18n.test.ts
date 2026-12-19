import { describe, expect, it } from "vitest";
import { de } from "./messages/de";
import { en } from "./messages/en";
import { tr } from "./messages/tr";
import { contentLocale, intlTag, isLocale, localeFromAcceptLanguage, locales } from "./config";
import { messagesFor } from "./dictionaries";

/** Alle Blattpfade eines Wörterbuchs (z. B. "auth.login.title"). */
function leaves(obj: unknown, prefix = ""): string[] {
  if (typeof obj === "string") return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
}
const placeholders = (s: string) => [...s.matchAll(/\{([a-z_]+)\}/gi)].map((m) => m[1]).sort();
const at = (obj: unknown, path: string) => path.split(".").reduce<unknown>((n, k) => (n as Record<string, unknown>)?.[k], obj) as string;

describe("Sprachen", () => {
  it("kennt de, en und tr", () => {
    expect(locales).toEqual(["de", "en", "tr"]);
    expect(isLocale("tr")).toBe(true);
    expect(isLocale("fr")).toBe(false);
  });

  it("wählt die Sprache aus dem Accept-Language-Header", () => {
    expect(localeFromAcceptLanguage("tr-TR,tr;q=0.9,en;q=0.8")).toBe("tr");
    expect(localeFromAcceptLanguage("en-GB,en;q=0.9")).toBe("en");
    expect(localeFromAcceptLanguage("fr-FR,fr;q=0.9,en;q=0.5")).toBe("en");
    expect(localeFromAcceptLanguage("fr-FR")).toBe("de");
    expect(localeFromAcceptLanguage("")).toBe("de");
  });

  it("formatiert Türkisch mit tr-TR und nutzt englische DB-Inhalte als Rückfall", () => {
    expect(intlTag("tr")).toBe("tr-TR");
    expect(intlTag("de")).toBe("de-DE");
    expect(contentLocale("tr")).toBe("en");
    expect(contentLocale("de")).toBe("de");
    expect(messagesFor("tr")).toBe(tr);
    expect(messagesFor("xx")).toBe(de);
  });

  it.each([["en", en], ["tr", tr]] as const)("%s hat alle Schlüssel von de und keine leeren Texte", (_name, dict) => {
    const deKeys = leaves(de).sort();
    expect(leaves(dict).sort()).toEqual(deKeys);
    for (const key of deKeys) expect(at(dict, key).trim().length > 0 || at(de, key) === "", key).toBe(true);
  });

  it("tr nutzt dieselben Platzhalter wie en (Übersetzungsvorlage)", () => {
    const mismatches = leaves(en).filter((key) => placeholders(at(tr, key)).join() !== placeholders(at(en, key)).join());
    expect(mismatches).toEqual([]);
  });

  it("tr enthält keine englischen Platzhalter (gleicher Text wie en nur für Marken, Einheiten, Fachkürzel)", () => {
    // Bewusst identische Texte: Marken/Eigennamen, Einheiten, international übliche Fach- und Lehnwörter.
    // Neue Einträge nur, wenn der Begriff im Türkischen tatsächlich so verwendet wird.
    const sameAllowed = new Set([
      "AMRAP", "EMOM", "Tabata", "Bar", "P", "ARR", "BIC", "Check-in", "Ctrl K", "Demo", "Deutsch", "English", "Form", "Form: {}", "IBAN", "Kettlebell", "Logo",
      "MRR", "No.", "Normal", "Online", "Online (Stripe)", "Open Food Facts", "PDF", "PayPal", "Platform", "Program",
      "Protein", "Push", "RIR", "RPE", "Set", "Spam", "TRX", "Tempo", "Test", "Türkçe", "Vegan", "Video", "Webhook",
      "RIR {}", "RPE {}", "{} kcal", "GPX", "Plan", "1 km", "{} /km", "{} bpm", "{} m", "cm", "g", "g/kg", "kcal", "kg", "km", "lb", "m", "ml", "%", "+{} ml", "{} kg", "{} km",
      "Squat", "Lunge", "Biceps curl", "{}×", "≈ {} × {}", "Meal prep", "HRV", "HRV (ms)", "{} ms", "Apple Health",
      "Instagram", "TikTok", "Facebook", "YouTube", "Espresso", "Cold brew", "{} mg", "50 mg",
      "Yoga", "Pilates", "HIIT", "Apple Watch",
    ]);
    const normalize = (s: string) => s.replace(/\{[a-z_]+\}/gi, "{}");
    const onlySymbols = (s: string) => normalize(s).replace(/[{}\s\d%+–→()·,.:\-/]/g, "") === "";
    const english = leaves(en).filter((key) => {
      const value = at(en, key);
      return at(tr, key) === value && !onlySymbols(value) && !sameAllowed.has(normalize(value));
    });
    expect(english).toEqual([]);
  });
});
