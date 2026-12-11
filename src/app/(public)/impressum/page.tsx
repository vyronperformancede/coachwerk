import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Impressum", alternates: { canonical: "/impressum" } };

export default function Page() {
  return <LegalPage doc="impressum" titleKey="marketing.footer.imprint" />;
}
