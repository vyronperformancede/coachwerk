import { formatDate, formatMoney, formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { TranslateFn } from "@/i18n/translate";
import type { CorrectionSnapshot, InvoiceSnapshot } from "@/server/payments";
import { PrintButton } from "@/components/ui/print-button";

/** Rechnung aus dem unveränderlichen Snapshot (Druckansicht, „Als PDF speichern“ im Browser). */
export function InvoiceView({ inv, status, t, locale, showDraftNotice }: { inv: InvoiceSnapshot | CorrectionSnapshot; status: string; t: TranslateFn; locale: Locale; showDraftNotice?: boolean }) {
  // Storno- bzw. Korrekturbeleg: eigener Titel, Verweis auf die Originalrechnung, keine Zahlungsangaben
  const correction = "kind" in inv ? inv : null;
  const money = (c: number) => formatMoney(c, locale, inv.currency);
  const period = inv.servicePeriod.start
    ? `${formatDate(inv.servicePeriod.start, locale)}${inv.servicePeriod.end ? ` – ${formatDate(inv.servicePeriod.end, locale)}` : ""}`
    : null;
  return (
    <article className="mx-auto max-w-3xl rounded-[var(--radius-card)] border border-line bg-surface p-6 text-sm print:max-w-none print:border-0 print:bg-transparent print:p-0 print:text-black">
      {showDraftNotice && <p className="mb-4 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs print:hidden">{t("payments.invoice.draftNotice")}</p>}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-base font-semibold">{inv.issuer.name}</p>
          <p>{inv.issuer.address}</p>
          <p>{inv.issuer.postalCode} {inv.issuer.city}</p>
          {inv.issuer.country && <p>{inv.issuer.country}</p>}
        </div>
        <PrintButton label={t("contracts.detail.print")} />
      </div>
      <div className="mb-8">
        <p className="text-xs text-fg-3 print:text-black">{t("payments.invoice.recipient")}</p>
        <p>{inv.recipient.name}</p>
        <p>{inv.recipient.address}</p>
        <p>{inv.recipient.postalCode} {inv.recipient.city}</p>
        {inv.recipient.country && <p>{inv.recipient.country}</p>}
      </div>
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold">{correction ? t(`payments.corrections.${correction.kind}`) : t("payments.invoice.title")} {inv.number}</h1>
        {!correction && status === "void" && <span className="text-lg font-bold text-danger">{t("payments.invoice.voided")}</span>}
        {!correction && ["paid", "partially_refunded", "refunded"].includes(status) && <span className="font-semibold text-success">{t("payments.invoice.paid")}</span>}
      </div>
      {correction && (
        <p className="mb-4 font-medium" data-testid="correction-ref">
          {t("payments.corrections.refersTo", { number: correction.refersTo.number, date: formatDate(correction.refersTo.issuedAt, locale) })}
        </p>
      )}
      <dl className="mb-6 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
        <dt className="text-fg-3 print:text-black">{t(correction ? "payments.corrections.number" : "payments.invoice.number")}</dt><dd>{inv.number}</dd>
        <dt className="text-fg-3 print:text-black">{t(correction ? "payments.corrections.date" : "payments.invoice.date")}</dt><dd>{formatDate(inv.issuedAt, locale)}</dd>
        <dt className="text-fg-3 print:text-black">{t("payments.invoice.customerNo")}</dt><dd>{inv.recipient.clientNumber}</dd>
        {"dueDate" in inv && inv.dueDate && <><dt className="text-fg-3 print:text-black">{t("payments.invoice.due")}</dt><dd>{formatDate(inv.dueDate, locale)}</dd></>}
      </dl>
      <p className="mb-4 text-xs">{period ? `${t("payments.invoice.servicePeriod")}: ${period}` : t(correction ? "payments.corrections.serviceDate" : "payments.invoice.serviceDate")}</p>
      <table className="mb-4 w-full border-collapse">
        <thead><tr className="border-b border-line text-left text-xs text-fg-3 print:text-black">
          <th className="py-2 pr-2 font-medium">{t("payments.invoice.position")}</th>
          <th className="py-2 pr-2 font-medium">{t("payments.fields.description")}</th>
          <th className="py-2 pr-2 text-right font-medium">{t("payments.invoice.quantity")}</th>
          <th className="py-2 text-right font-medium">{t("payments.columns.amount")}</th>
        </tr></thead>
        <tbody>
          {inv.items.map((it, i) => (
            <tr key={i} className="border-b border-line">
              <td className="py-2 pr-2">{i + 1}</td><td className="py-2 pr-2">{it.description}</td>
              <td className="py-2 pr-2 text-right">{it.quantity}</td><td className="py-2 text-right tabular-nums">{money(it.amountCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto w-full max-w-xs space-y-1">
        {inv.taxMode === "standard" && (
          <>
            <div className="flex justify-between"><dt>{t("payments.invoice.net")}</dt><dd className="tabular-nums">{money(inv.netCents)}</dd></div>
            <div className="flex justify-between"><dt>{t("payments.invoice.tax", { rate: formatNumber(inv.taxRateBps / 100, locale, 2) })}</dt><dd className="tabular-nums">{money(inv.taxCents)}</dd></div>
          </>
        )}
        <div className="flex justify-between border-t border-line pt-1 font-semibold"><dt>{t("payments.invoice.total")}</dt><dd className="tabular-nums">{money(inv.grossCents)}</dd></div>
      </dl>
      {inv.taxMode === "small_business" && <p className="mt-4 text-xs">{t("payments.invoice.smallBusiness")}</p>}
      {correction && <p className="mt-4 text-xs">{t(correction.kind === "cancellation" ? "payments.corrections.cancellationNote" : "payments.corrections.refundNote")}</p>}
      {"bank" in inv && inv.bank && (
        <div className="mt-6 text-xs">
          <p>{t("payments.invoice.payTo")}</p>
          <p>{inv.bank.holder} · IBAN {inv.bank.iban}{inv.bank.bic ? ` · BIC ${inv.bank.bic}` : ""}{inv.bank.bankName ? ` · ${inv.bank.bankName}` : ""}</p>
        </div>
      )}
      <footer className="mt-8 space-y-1 border-t border-line pt-4 text-xs text-fg-3 print:text-black">
        {inv.issuer.taxNumber && <p>{t("payments.invoice.taxNumber")}: {inv.issuer.taxNumber}</p>}
        {inv.issuer.vatId && <p>{t("payments.invoice.vatId")}: {inv.issuer.vatId}</p>}
        {inv.footer && <p className="whitespace-pre-wrap">{inv.footer}</p>}
      </footer>
    </article>
  );
}
