import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Rendert Rechtstexte aus docs/legal/*.md (einfaches, sicheres Markdown-Subset).
 * Die Texte sind ENTWÜRFE und müssen vor Veröffentlichung juristisch geprüft werden.
 */
export async function LegalBody({ doc }: { doc: "impressum" | "datenschutz" | "agb" }) {
  const md = await readFile(path.join(process.cwd(), "docs", "legal", `${doc}.md`), "utf8");
  const blocks = md.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-4 text-sm leading-relaxed text-fg-2">
      {blocks.map((b, i) => {
        if (b.startsWith("## ")) return <h2 key={i} className="pt-4 text-lg font-semibold text-fg">{b.slice(3)}</h2>;
        if (b.startsWith("# ")) return null;
        if (b.split("\n").every((l) => l.startsWith("- ")))
          return <ul key={i} className="list-disc space-y-1 pl-5">{b.split("\n").map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul>;
        return <p key={i} className="whitespace-pre-line">{b}</p>;
      })}
    </div>
  );
}
