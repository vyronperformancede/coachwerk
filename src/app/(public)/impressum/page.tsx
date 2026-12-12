import { LegalPage } from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("imprint", { alternates: { canonical: "/impressum" } });

export default function Page() {
  return <LegalPage doc="impressum" titleKey="marketing.footer.imprint" />;
}
