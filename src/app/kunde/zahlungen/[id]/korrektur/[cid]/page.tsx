import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadCorrection, type CorrectionSnapshot } from "@/server/payments";
import { InvoiceView } from "@/components/payments/invoice-view";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("invoice", { robots: { index: false } });

/** Storno- oder Korrekturbeleg für die eigene Rechnung (Kunden-App). */
export default async function ClientCorrectionPage({ params }: PageProps<"/kunde/zahlungen/[id]/korrektur/[cid]">) {
  const { clientId } = await requireClient();
  const { id, cid } = await params;
  const c = await loadCorrection(id, cid);
  if (!c || c.client_id !== clientId) notFound();
  const { t, locale } = await getT();
  return <InvoiceView inv={c.document as unknown as CorrectionSnapshot} status="" t={t} locale={locale} />;
}
