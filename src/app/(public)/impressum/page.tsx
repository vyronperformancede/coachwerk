import { LegalPage, wantsGermanVersion } from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("imprint", { alternates: { canonical: "/impressum" } });

export default async function Page({ searchParams }: PageProps<"/impressum">) {
  return <LegalPage doc="impressum" titleKey="marketing.footer.imprint" path="/impressum" german={await wantsGermanVersion(searchParams)} />;
}
