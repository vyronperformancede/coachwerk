import Link from "next/link";
import { getT } from "@/i18n/server";
import { pageMetadata } from "@/lib/page-meta";
import { Alert } from "@/components/ui/feedback";
import { UnsubscribeForm } from "@/components/account-extra/unsubscribe-form";

export const generateMetadata = () => pageMetadata("newsletterUnsubscribe", { robots: { index: false } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Abmeldung vom Monats-Newsletter ohne Login (Link aus der Mail). */
export default async function NewsletterUnsubscribePage({ searchParams }: PageProps<"/newsletter/abmelden">) {
  const { t } = await getT();
  const sp = await searchParams;
  const token = typeof sp.t === "string" && UUID.test(sp.t) ? sp.t : null;
  return (
    <>
      <h1 className="mb-2 text-xl font-semibold">{t("accountExtra.newsletter.page.title")}</h1>
      {token ? (
        <div className="space-y-4">
          <p className="text-sm text-fg-2">{t("accountExtra.newsletter.page.text")}</p>
          <UnsubscribeForm token={token} />
        </div>
      ) : (
        <div className="space-y-4">
          <Alert tone="warning">{t("accountExtra.newsletter.page.invalid")}</Alert>
          <Link href="/login" className="text-sm text-gold underline underline-offset-2">{t("accountExtra.newsletter.page.settings")}</Link>
        </div>
      )}
    </>
  );
}
