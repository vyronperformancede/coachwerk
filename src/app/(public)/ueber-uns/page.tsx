import { getT } from "@/i18n/server";
import { PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("about", "/ueber-uns");

export default async function AboutPage() {
  const { t } = await getT();
  return (
    <>
      <PageIntro title={t("site.about.title")} />
      <section className="mx-auto max-w-3xl space-y-4 px-4 pb-16 text-fg-2">
        <p>{t("site.about.p1")}</p>
        <p>{t("site.about.p2")}</p>
        <p>{t("site.about.p3")}</p>
      </section>
    </>
  );
}
