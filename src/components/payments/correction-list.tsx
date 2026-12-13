import Link from "next/link";
import { formatDate, formatMoney } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { TranslateFn } from "@/i18n/translate";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

/** Liste der Storno- und Korrekturbelege einer Forderung mit Links zur Druckansicht. */
export function CorrectionList({ items, hrefBase, t, locale }: {
  items: { id: string; kind: "cancellation" | "refund"; number: string; issued_at: string; gross_cents: number; currency: string }[];
  hrefBase: string; t: TranslateFn; locale: Locale;
}) {
  if (!items.length) return null;
  return (
    <Card className="print:hidden" data-testid="corrections">
      <CardHeader title={t("payments.corrections.title")} description={t("payments.corrections.hint")} />
      <CardBody>
        <ul className="divide-y divide-line text-sm">
          {items.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{t(`payments.corrections.${c.kind}`)} {c.number} · {formatDate(c.issued_at, locale)}</span>
              <span className="flex items-center gap-3">
                <span className="tabular-nums">−{formatMoney(c.gross_cents, locale, c.currency)}</span>
                <Link href={`${hrefBase}/${c.id}`} className="text-gold hover:underline">{t("payments.corrections.view")}</Link>
              </span>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
