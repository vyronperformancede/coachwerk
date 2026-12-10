import { AudiencePage } from "@/components/marketing/audience-page";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("personalTrainers", "/fuer-personal-trainer");

export default function Page() {
  return <AudiencePage audience="personalTrainers" />;
}
