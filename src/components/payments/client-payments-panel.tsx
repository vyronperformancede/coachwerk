import Link from "next/link";
import { Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatMoney } from "@/i18n/format";
import { isOverdue, loadPayments } from "@/server/payments";
import { requestTime } from "@/lib/time";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { PaymentStatusBadge } from "./payment-status";

/** Zahlungsstatus in der Kundenakte (nur mit Zahlungsrecht und Tariffunktion eingebunden). */
export async function ClientPaymentsPanel({ clientId, canManage }: { clientId: string; canManage: boolean }) {
  const { t, locale } = await getT();
  const payments = await loadPayments({ clientId, limit: 10 });
  const today = new Date(requestTime()).toISOString().slice(0, 10);
  return (
    <Card>
      <CardHeader title={t("payments.clientPanel")} action={canManage &&
        <Link href={`/app/zahlungen/neu?kunde=${clientId}`} className={buttonClasses("ghost", "sm")}><Plus className="size-4" aria-hidden />{t("payments.newPayment")}</Link>
      } />
      <CardBody>
        {payments.length === 0 ? <p className="text-sm text-fg-2">{t("payments.clientPanelEmpty")}</p> : (
          <ul className="space-y-2">
            {payments.map((p) => (
              <li key={p.id}>
                <Link href={`/app/zahlungen/${p.id}`} className="flex flex-wrap items-center gap-2 text-sm hover:text-gold">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{p.description}</span>
                    <span className="block text-xs text-fg-3">{formatMoney(p.amount_cents, locale, p.currency)}{p.due_date ? ` · ${formatDate(p.due_date, locale)}` : ""}</span>
                  </span>
                  <PaymentStatusBadge status={p.status} overdue={isOverdue(p, today)} t={t} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
