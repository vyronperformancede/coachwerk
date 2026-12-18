import { loadMyBanners } from "@/server/admin-growth";
import { DismissibleBanner } from "./dismissible-banner";

/** Gezielte Banner aus dem Admin-Bereich (nach Zielgruppe und Tarif, per RPC gefiltert). */
export async function TargetedBanners({ orgId }: { orgId: string }) {
  const banners = await loadMyBanners(orgId);
  if (!banners.length) return null;
  return <>{banners.map((b) => <DismissibleBanner key={b.id} id={b.id} tone={b.tone} message={b.message} />)}</>;
}
