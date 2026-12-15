import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadCorrection, type CorrectionSnapshot } from "@/server/payments";
import { InvoiceView } from "@/components/payments/invoice-view";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("invoice", { robots: { index: false } });

/** Druckansicht eines Storno- oder Korrekturbelegs (Coach). */
export default async function CorrectionPage({ params }: PageProps<"/app/zahlungen/[id]/korrektur/[cid]">) {
  await requirePermission("payments.view");
  const { id, cid } = await params;
  const c = await loadCorrection(id, cid);
  if (!c) notFound();
  const { t, locale } = await getT();
  return <InvoiceView inv={c.document as unknown as CorrectionSnapshot} status="" t={t} locale={locale} />;
}
