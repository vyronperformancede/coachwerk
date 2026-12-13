import { LegalPage, wantsGermanVersion } from "@/components/legal/legal-page";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("termsOfUse", "/nutzungsbedingungen");

export default async function Page({ searchParams }: PageProps<"/nutzungsbedingungen">) {
  return <LegalPage doc="nutzungsbedingungen" titleKey="marketing.footer.consumerTerms" path="/nutzungsbedingungen" german={await wantsGermanVersion(searchParams)} />;
}
