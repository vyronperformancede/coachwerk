import { readFile } from "node:fs/promises";
import path from "node:path";
import { getT } from "@/i18n/server";
import { PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("changelog", "/neuerungen");

/** Öffentliche Fassung von CHANGELOG.md: nur Überschriften und Punkte, ohne interne Testangaben. */
async function loadReleases() {
  const md = await readFile(path.join(process.cwd(), "CHANGELOG.md"), "utf8");
  const releases: { title: string; items: string[] }[] = [];
  for (const line of md.split("\n")) {
    if (line.startsWith("## ")) releases.push({ title: line.slice(3).replace(/^\[Unreleased\]\s*–\s*/, ""), items: [] });
    else if (line.startsWith("- ") && releases.length && !/\b(RLS|E2E|Unit|Tests?|Migration)\b/i.test(line)) releases.at(-1)!.items.push(line.slice(2));
  }
  return releases.filter((r) => r.items.length);
}

export default async function ChangelogPage() {
  const { t } = await getT();
  const releases = await loadReleases();
  return (
    <>
      <PageIntro title={t("site.changelog.title")} intro={t("site.changelog.intro")} />
      <section className="mx-auto max-w-3xl space-y-8 px-4 pb-16">
        {releases.map((r) => (
          <article key={r.title}>
            <h2 className="text-lg font-semibold">{r.title}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-fg-2">{r.items.map((i) => <li key={i}>{i.replace(/`/g, "")}</li>)}</ul>
          </article>
        ))}
      </section>
    </>
  );
}
