import { getT } from "@/i18n/server";
import { intlTag } from "@/i18n/config";
import { PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";
import { CHANGELOG } from "@/content/changelog";
import { chatReplyAdvertised, cycleModuleEnabled, voiceCheckinAdvertised } from "@/server/billing";

export const generateMetadata = () => siteMetadata("changelog", "/neuerungen");

/** Öffentliche Neuerungen in der Sprache der Besucher (Inhalt: src/content/changelog.ts; CHANGELOG.md bleibt technisch). */
export default async function ChangelogPage() {
  const { t, locale } = await getT();
  const [cycleOn, chatOn, voiceOn] = await Promise.all([cycleModuleEnabled(), chatReplyAdvertised(), voiceCheckinAdvertised()]);
  const date = new Intl.DateTimeFormat(intlTag(locale), { dateStyle: "long", timeZone: "UTC" });
  return (
    <>
      <PageIntro title={t("site.changelog.title")} intro={t("site.changelog.intro")} />
      <section className="mx-auto max-w-3xl space-y-8 px-4 pb-16">
        {CHANGELOG[locale].filter((r) => (r.requires !== "cycle" || cycleOn) && (r.requires !== "chatReply" || chatOn) && (r.requires !== "voiceCheckin" || voiceOn)).map((r) => (
          <article key={`${r.date}-${r.title}`}>
            <p className="text-xs uppercase tracking-wider text-fg-3"><time dateTime={r.date}>{date.format(new Date(`${r.date}T00:00:00Z`))}</time></p>
            <h2 className="mt-1 text-lg font-semibold">{r.title}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-fg-2">{r.items.map((i) => <li key={i}>{i}</li>)}</ul>
          </article>
        ))}
      </section>
    </>
  );
}
