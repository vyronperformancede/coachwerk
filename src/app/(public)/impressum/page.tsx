import { LegalPage, wantsGermanVersion } from "@/components/legal/legal-page";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("imprint", "/impressum");

export default async function Page({ searchParams }: PageProps<"/impressum">) {
  return <LegalPage doc="impressum" titleKey="marketing.footer.imprint" path="/impressum" german={await wantsGermanVersion(searchParams)} />;
}
