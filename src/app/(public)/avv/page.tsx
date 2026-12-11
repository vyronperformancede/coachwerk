import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Auftragsverarbeitungsvertrag", alternates: { canonical: "/avv" } };

export default function Page() {
  return <LegalPage doc="avv" titleKey="marketing.footer.dpa" />;
}
