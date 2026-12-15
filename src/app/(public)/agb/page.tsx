import { LegalPage, wantsGermanVersion } from "@/components/legal/legal-page";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("terms", "/agb");

export default async function Page({ searchParams }: PageProps<"/agb">) {
  return <LegalPage doc="agb" titleKey="marketing.footer.terms" path="/agb" german={await wantsGermanVersion(searchParams)} />;
}
