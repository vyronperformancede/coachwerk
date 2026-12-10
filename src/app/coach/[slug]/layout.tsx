import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { Logo } from "@/components/brand/logo";
import { loadSite } from "@/server/site";
import { siteAssetUrl } from "@/lib/site";

const slugRe = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;

/** Rahmen der öffentlichen Coach-Website (eigenes Logo, eigene Rechtstexte). */
export default async function CoachSiteLayout({ children, params }: LayoutProps<"/coach/[slug]">) {
  const { slug } = await params;
  if (!slugRe.test(slug)) notFound();
  const site = await loadSite(slug);
  if (!site) notFound();
  const { t } = await getT();
  const logo = siteAssetUrl(site.logo_path);
  return (
    <div className="flex min-h-dvh flex-col">
      {site.draft && <p role="status" className="bg-warning/20 px-4 py-2 text-center text-sm text-fg">{t("coachSite.draftBanner")}</p>}
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-4">
          <Link href={`/coach/${slug}`} className="flex min-h-11 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- öffentliche, bereits optimierte WebP-Datei */}
            {logo ? <img src={logo} alt={site.name} className="h-10 w-auto" /> : <span className="text-lg font-semibold">{site.name}</span>}
          </Link>
          {site.forms.length > 0 && <Link href={`/bewerbung/${slug}`} className="text-sm text-gold hover:underline">{t("coachSite.apply")}</Link>}
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">{children}</main>
      <footer className="border-t border-line py-6 text-center text-xs text-fg-3">
        <p className="space-x-4">
          <Link href={`/coach/${slug}/impressum`} className="inline-block py-2 hover:text-fg">{t("marketing.footer.imprint")}</Link>
          <Link href={`/coach/${slug}/datenschutz`} className="inline-block py-2 hover:text-fg">{t("marketing.footer.privacy")}</Link>
        </p>
        <div className="mt-3 flex items-center justify-center gap-2"><span>{t("leads.public.poweredBy")}</span><Logo compact /></div>
      </footer>
    </div>
  );
}
