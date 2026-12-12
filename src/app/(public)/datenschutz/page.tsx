import { LegalPage, wantsGermanVersion } from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("privacy", { alternates: { canonical: "/datenschutz" } });

export default async function Page({ searchParams }: PageProps<"/datenschutz">) {
  return <LegalPage doc="datenschutz" titleKey="marketing.footer.privacy" path="/datenschutz" german={await wantsGermanVersion(searchParams)} />;
}
