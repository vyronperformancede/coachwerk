import { readFile } from "node:fs/promises";
import path from "node:path";
import { brand } from "@/config/brand";
import { legalPlaceholders } from "@/config/legal";
import type { Locale } from "@/i18n/config";

export type LegalDoc = "impressum" | "datenschutz" | "agb" | "avv" | "nutzungsbedingungen" | "widerruf";

type Line = { text: string; dropped: boolean };

/**
 * Rendert Rechtstexte aus docs/legal/*.md (einfaches, sicheres Markdown-Subset: #, ##, ###, "- "-Listen, Absätze).
 * Übersetzungen liegen in docs/legal/en|tr/*.md (nur zur Information, maßgeblich ist die deutsche Fassung);
 * fehlt eine Übersetzung, wird die deutsche Fassung angezeigt.
 * Platzhalter {{key}} werden aus src/config/legal.ts gefüllt. Zeilen mit leerer optionaler Angabe entfallen;
 * steht eine Überschrift im selben Block und entfällt ihr gesamter Inhalt, entfällt auch die Überschrift.
 */
export async function readLegalDoc(doc: LegalDoc, locale: Locale): Promise<{ md: string; locale: Locale }> {
  const base = path.join(process.cwd(), "docs", "legal");
  if (locale !== "de") {
    try {
      return { md: await readFile(path.join(base, locale, `${doc}.md`), "utf8"), locale };
    } catch {
      // Keine Übersetzung vorhanden → deutsche Fassung
    }
  }
  return { md: await readFile(path.join(base, `${doc}.md`), "utf8"), locale: "de" };
}

export async function LegalBody({ doc, locale = "de" }: { doc: LegalDoc; locale?: Locale }) {
  const { md, locale: shown } = await readLegalDoc(doc, locale);
  const values = legalPlaceholders({ product: brand.productName, domain: new URL(brand.defaultUrl).host }, shown);
  const fill = (raw: string): Line => {
    let dropped = false;
    const text = raw.replace(/\{\{(\w+)\}\}/g, (token, key: string) => {
      const v = values[key];
      if (v === null) dropped = true;
      return v ?? (v === null ? "" : token);
    });
    return { text, dropped };
  };
  const blocks: string[][] = [];
  for (const raw of md.split(/\n{2,}/)) {
    const all = raw.trim().split("\n").map(fill);
    const kept = all.filter((l) => !l.dropped).map((l) => l.text);
    const isHeading = (s: string) => /^#{1,3} /.test(s);
    if (kept.length === 0) continue;
    if (kept.length === 1 && isHeading(kept[0]) && all.length > 1) continue;
    blocks.push(kept);
  }
  return (
    <div className="space-y-4 text-sm leading-relaxed text-fg-2">
      {blocks.map((lines, i) => {
        const [first, ...rest] = lines;
        if (first.startsWith("# ")) return null;
        if (first.startsWith("## ") || first.startsWith("### ")) {
          const h3 = first.startsWith("### ");
          return (
            <div key={i} className="space-y-2">
              {h3
                ? <h3 className="pt-2 text-base font-semibold text-fg">{first.slice(4)}</h3>
                : <h2 className="pt-4 text-lg font-semibold text-fg">{first.slice(3)}</h2>}
              {rest.length > 0 && <p className="whitespace-pre-line">{rest.join("\n")}</p>}
            </div>
          );
        }
        if (lines.every((l) => l.startsWith("- ")))
          return <ul key={i} className="list-disc space-y-1 pl-5">{lines.map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul>;
        return <p key={i} className="whitespace-pre-line">{lines.join("\n")}</p>;
      })}
    </div>
  );
}
