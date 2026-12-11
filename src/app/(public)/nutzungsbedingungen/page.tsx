import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Nutzungsbedingungen für Selbst-Tracker", alternates: { canonical: "/nutzungsbedingungen" } };

export default function Page() {
  return <LegalPage doc="nutzungsbedingungen" titleKey="marketing.footer.consumerTerms" />;
}
