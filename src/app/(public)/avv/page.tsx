import { LegalPage, wantsGermanVersion } from "@/components/legal/legal-page";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("dpa", "/avv");

export default async function Page({ searchParams }: PageProps<"/avv">) {
  return <LegalPage doc="avv" titleKey="marketing.footer.dpa" path="/avv" german={await wantsGermanVersion(searchParams)} />;
}
