import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadCorrections, loadPayment, type InvoiceSnapshot } from "@/server/payments";
import { CorrectionList } from "@/components/payments/correction-list";
import { InvoiceView } from "@/components/payments/invoice-view";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("invoice", { robots: { index: false } });

export default async function ClientInvoicePage({ params }: PageProps<"/kunde/zahlungen/[id]">) {
  const { clientId } = await requireClient();
  const { id } = await params;
  const p = await loadPayment(id);
  if (!p?.invoice || p.client_id !== clientId) notFound();
  const [{ t, locale }, corrections] = await Promise.all([getT(), loadCorrections(p.id)]);
  return (
    <div className="space-y-4">
      <InvoiceView inv={p.invoice as unknown as InvoiceSnapshot} status={p.status} t={t} locale={locale} />
      <div className="mx-auto max-w-3xl"><CorrectionList items={corrections} hrefBase={`/kunde/zahlungen/${p.id}/korrektur`} t={t} locale={locale} /></div>
    </div>
  );
}
