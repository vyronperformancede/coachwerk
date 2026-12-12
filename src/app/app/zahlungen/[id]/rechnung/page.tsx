import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadPayment, type InvoiceSnapshot } from "@/server/payments";
import { InvoiceView } from "@/components/payments/invoice-view";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("invoice", { robots: { index: false } });

export default async function InvoicePage({ params }: PageProps<"/app/zahlungen/[id]/rechnung">) {
  await requirePermission("payments.view");
  const { id } = await params;
  const p = await loadPayment(id);
  if (!p?.invoice) notFound();
  const { t, locale } = await getT();
  return <InvoiceView inv={p.invoice as unknown as InvoiceSnapshot} status={p.status} t={t} locale={locale} showDraftNotice />;
}
