import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadPayment, type InvoiceSnapshot } from "@/server/payments";
import { InvoiceView } from "@/components/payments/invoice-view";

export const metadata: Metadata = { title: "Rechnung", robots: { index: false } };

export default async function ClientInvoicePage({ params }: PageProps<"/kunde/zahlungen/[id]">) {
  const { clientId } = await requireClient();
  const { id } = await params;
  const p = await loadPayment(id);
  if (!p?.invoice || p.client_id !== clientId) notFound();
  const { t, locale } = await getT();
  return <InvoiceView inv={p.invoice as unknown as InvoiceSnapshot} status={p.status} t={t} locale={locale} />;
}
