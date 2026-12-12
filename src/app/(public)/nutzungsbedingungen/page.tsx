import { LegalPage } from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("termsOfUse", { alternates: { canonical: "/nutzungsbedingungen" } });

export default function Page() {
  return <LegalPage doc="nutzungsbedingungen" titleKey="marketing.footer.consumerTerms" />;
}
