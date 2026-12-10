import { AudiencePage } from "@/components/marketing/audience-page";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("nutritionCoaches", "/fuer-ernaehrungscoaches");

export default function Page() {
  return <AudiencePage audience="nutritionCoaches" />;
}
