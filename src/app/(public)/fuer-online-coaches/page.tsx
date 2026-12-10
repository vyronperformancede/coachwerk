import { AudiencePage } from "@/components/marketing/audience-page";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("onlineCoaches", "/fuer-online-coaches");

export default function Page() {
  return <AudiencePage audience="onlineCoaches" />;
}
