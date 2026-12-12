import { LegalPage, wantsGermanVersion } from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("terms", { alternates: { canonical: "/agb" } });

export default async function Page({ searchParams }: PageProps<"/agb">) {
  return <LegalPage doc="agb" titleKey="marketing.footer.terms" path="/agb" german={await wantsGermanVersion(searchParams)} />;
}
