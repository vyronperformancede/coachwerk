import { formatDateTime } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { TranslateFn } from "@/i18n/translate";
import { PrintLogo } from "@/components/brand/logo";
import { PrintButton } from "@/components/ui/print-button";

/** Druckansicht eines festgeschriebenen Vertrags inkl. Bestätigungsvermerk und Prüfsumme. */
export function ContractPrint({ c, t, locale }: {
  c: { title: string; body: string | null; body_sha256: string | null; sent_at: string | null; accepted_at: string | null }; t: TranslateFn; locale: Locale;
}) {
  return (
    <article className="mx-auto max-w-3xl print:max-w-none">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <PrintLogo />
        <PrintButton label={t("contracts.detail.print")} />
      </div>
      <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">{c.body}</pre>
      <footer className="mt-8 space-y-1 border-t border-line pt-4 text-xs text-fg-3">
        {c.sent_at && <p>{t("contracts.detail.sentOn", { date: formatDateTime(c.sent_at, locale) })}</p>}
        {c.accepted_at && <p>{t("contracts.detail.acceptedOn", { date: formatDateTime(c.accepted_at, locale) })}</p>}
        {c.body_sha256 && <p className="break-all font-mono">{t("contracts.detail.hash")}: {c.body_sha256}</p>}
      </footer>
    </article>
  );
}
