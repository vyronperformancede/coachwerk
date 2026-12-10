import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { loadSite } from "@/server/site";

export async function generateMetadata({ params }: PageProps<"/coach/[slug]/datenschutz">): Promise<Metadata> {
  const { slug } = await params;
  const site = await loadSite(slug);
  const { t } = await getT();
  return site ? { title: { absolute: `${t("coachSite.privacyTitle")} · ${site.name}` }, robots: { index: false, follow: true } } : {};
}

/** Rechtstext, den der Coach selbst verantwortet (keine Vorlage der Plattform). */
export default async function CoachDatenschutzPage({ params }: PageProps<"/coach/[slug]/datenschutz">) {
  const { slug } = await params;
  const site = await loadSite(slug);
  if (!site) notFound();
  const { t } = await getT();
  return (
    <article className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("coachSite.privacyTitle")}</h1>
      {site.privacy
        ? <div className="whitespace-pre-line break-words text-sm leading-relaxed text-fg-2">{site.privacy}</div>
        : <p className="text-sm text-fg-3">{t("coachSite.legalMissing")}</p>}
      <p className="text-xs text-fg-3">{t("coachSite.platformNote")} <Link href="/datenschutz" className="text-gold underline">{t("coachSite.platformPrivacy")}</Link></p>
      <p><Link href={`/coach/${slug}`} className="inline-block py-2 text-sm text-gold hover:underline">{t("coachSite.back")}</Link></p>
    </article>
  );
}
