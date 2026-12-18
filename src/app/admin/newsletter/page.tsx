import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { requireSuperAdmin } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { nextNewsletter } from "@/lib/newsletter";
import { monthLabel, newsletterBody, releasesOf } from "@/server/newsletter";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { NewsletterTestButton } from "@/components/account-extra/newsletter-test-button";

export const dynamic = "force-dynamic";
export const generateMetadata = () => pageMetadata("adminNewsletter");

/** Super-Admin: Vorschau der nächsten Ausgabe, Empfänger/Abmeldungen und Versandprotokoll. */
export default async function AdminNewsletterPage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: stats }, { data: issues }] = await Promise.all([
    supabase.rpc("admin_newsletter_stats"),
    supabase.from("newsletter_issues").select("month, queued_at, recipients, releases").order("month", { ascending: false }).limit(24),
  ]);
  const s = (stats ?? { audience: 0, optedOut: 0 }) as { audience: number; optedOut: number };
  const next = nextNewsletter(new Date());
  const releases = await releasesOf(next.month, "de");
  const label = monthLabel(next.month, locale);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("accountExtra.newsletter.admin.title")} description={t("accountExtra.newsletter.admin.text")} />
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [t("accountExtra.newsletter.admin.audience"), s.audience - s.optedOut],
          [t("accountExtra.newsletter.admin.optedOut"), s.optedOut],
          [t("accountExtra.newsletter.admin.next"), t("accountExtra.newsletter.admin.nextAt", { date: formatDate(next.sendDate, locale) })],
        ].map(([k, v]) => (
          <Card key={String(k)}><CardBody><p className="text-xs text-fg-3">{k}</p><p className="mt-1 text-xl font-semibold text-gold">{v}</p></CardBody></Card>
        ))}
      </div>
      <Card>
        <CardHeader title={`${t("accountExtra.newsletter.admin.preview")} · ${label}`} action={releases.length ? <NewsletterTestButton /> : undefined} />
        <CardBody>
          {releases.length ? (
            <pre className="whitespace-pre-wrap break-words rounded-lg bg-surface-2 p-4 font-sans text-sm text-fg-2" data-testid="newsletter-preview">
              {newsletterBody("de", next.month, releases, null)}
            </pre>
          ) : <Alert>{t("accountExtra.newsletter.admin.empty", { month: label })}</Alert>}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("accountExtra.newsletter.admin.history")} />
        <CardBody>
          {!issues?.length ? <p className="text-sm text-fg-3">{t("accountExtra.newsletter.admin.noHistory")}</p> : (
            <ul className="divide-y divide-line text-sm">
              {issues.map((i) => (
                <li key={i.month} className="flex flex-wrap justify-between gap-2 py-2">
                  <span className="font-medium text-fg">{monthLabel(i.month.slice(0, 7), locale)}</span>
                  <span className="text-fg-3">
                    {t("accountExtra.newsletter.admin.releases")}: {i.releases} · {t("accountExtra.newsletter.admin.recipients")}: {i.recipients} · {t("accountExtra.newsletter.admin.queued")} {formatDate(i.queued_at, locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
