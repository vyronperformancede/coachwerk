import { LegalPage } from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("privacy", { alternates: { canonical: "/datenschutz" } });

export default function Page() {
  return <LegalPage doc="datenschutz" titleKey="marketing.footer.privacy" />;
}
