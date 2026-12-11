import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Allgemeine Geschäftsbedingungen", alternates: { canonical: "/agb" } };

export default function Page() {
  return <LegalPage doc="agb" titleKey="marketing.footer.terms" />;
}
