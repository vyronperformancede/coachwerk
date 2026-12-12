import { LegalPage } from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("dpa", { alternates: { canonical: "/avv" } });

export default function Page() {
  return <LegalPage doc="avv" titleKey="marketing.footer.dpa" />;
}
