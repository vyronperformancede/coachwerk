import { LegalPage } from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("terms", { alternates: { canonical: "/agb" } });

export default function Page() {
  return <LegalPage doc="agb" titleKey="marketing.footer.terms" />;
}
