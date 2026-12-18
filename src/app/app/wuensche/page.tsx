import { requireStaff } from "@/server/auth";
import { pageMetadata } from "@/lib/page-meta";
import { WishesBoard } from "@/components/admin-growth/wishes-board";

export const generateMetadata = () => pageMetadata("wishes");

export default async function CoachWishesPage() {
  const { user } = await requireStaff();
  return <WishesBoard audience="coach" userId={user.id} />;
}
