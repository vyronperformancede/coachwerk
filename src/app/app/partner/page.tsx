import { requireStaff } from "@/server/auth";
import { pageMetadata } from "@/lib/page-meta";
import { PartnerArea } from "@/components/admin-growth/partner-area";

export const generateMetadata = () => pageMetadata("partnerArea");

export default async function CoachPartnerPage() {
  await requireStaff();
  return <PartnerArea />;
}
