import { LegalPage, wantsGermanVersion } from "@/components/legal/legal-page";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("privacy", "/datenschutz");

export default async function Page({ searchParams }: PageProps<"/datenschutz">) {
  return <LegalPage doc="datenschutz" titleKey="marketing.footer.privacy" path="/datenschutz" german={await wantsGermanVersion(searchParams)} />;
}
