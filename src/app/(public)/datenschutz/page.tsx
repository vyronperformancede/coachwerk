import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Datenschutzerklärung", alternates: { canonical: "/datenschutz" } };

export default function Page() {
  return <LegalPage doc="datenschutz" titleKey="marketing.footer.privacy" />;
}
