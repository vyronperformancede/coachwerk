import { getT } from "@/i18n/server";
import { ContactForm } from "@/components/marketing/contact-form";
import { PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";
import { contactEmails } from "@/config/legal";

export const generateMetadata = () => siteMetadata("contact", "/kontakt");

export default async function ContactPage() {
  const { t } = await getT();
  return (
    <>
      <PageIntro title={t("site.contact.title")} intro={t("site.contact.intro")} />
      <section className="mx-auto max-w-2xl space-y-8 px-4 pb-16">
        <ContactForm />
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <h2 className="text-base font-semibold text-fg">{t("site.contact.direct.title")}</h2>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            {(["support", "billing", "partner", "privacy"] as const).map((k) => (
              <div key={k} className="min-w-0">
                <dt className="text-fg-2">{t(`site.contact.direct.${k}`)}</dt>
                <dd><a href={`mailto:${contactEmails[k]}`} className="break-all font-medium text-gold hover:underline">{contactEmails[k]}</a></dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-fg-3">{t("site.contact.direct.note")}</p>
        </div>
      </section>
    </>
  );
}
