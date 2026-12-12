import { LegalPage, wantsGermanVersion } from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("termsOfUse", { alternates: { canonical: "/nutzungsbedingungen" } });

export default async function Page({ searchParams }: PageProps<"/nutzungsbedingungen">) {
  return <LegalPage doc="nutzungsbedingungen" titleKey="marketing.footer.consumerTerms" path="/nutzungsbedingungen" german={await wantsGermanVersion(searchParams)} />;
}
