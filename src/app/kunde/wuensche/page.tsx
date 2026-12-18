import { requireUser } from "@/server/auth";
import { pageMetadata } from "@/lib/page-meta";
import { WishesBoard } from "@/components/admin-growth/wishes-board";

export const generateMetadata = () => pageMetadata("wishes");

export default async function UserWishesPage() {
  const user = await requireUser();
  return <WishesBoard audience="user" userId={user.id} />;
}
