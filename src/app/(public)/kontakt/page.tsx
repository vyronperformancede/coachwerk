import { getT } from "@/i18n/server";
import { ContactForm } from "@/components/marketing/contact-form";
import { PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("contact", "/kontakt");

export default async function ContactPage() {
  const { t } = await getT();
  return (
    <>
      <PageIntro title={t("site.contact.title")} intro={t("site.contact.intro")} />
      <section className="mx-auto max-w-2xl px-4 pb-16"><ContactForm /></section>
    </>
  );
}
