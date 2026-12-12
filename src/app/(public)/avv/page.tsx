import { LegalPage, wantsGermanVersion } from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("dpa", { alternates: { canonical: "/avv" } });

export default async function Page({ searchParams }: PageProps<"/avv">) {
  return <LegalPage doc="avv" titleKey="marketing.footer.dpa" path="/avv" german={await wantsGermanVersion(searchParams)} />;
}
