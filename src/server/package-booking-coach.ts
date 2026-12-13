import "server-only";
import { createClient } from "@/lib/supabase/server";
import { connectConfig } from "@/lib/stripe";

/** Voraussetzungen für „Jetzt buchen“ eines Pakets aus Sicht des Teams (RLS-Client). */
export async function bookingReadiness(organizationId: string, packageId: string) {
  const supabase = await createClient();
  const [{ data: acc }, { data: site }] = await Promise.all([
    supabase.from("payment_accounts").select("charges_enabled").eq("organization_id", organizationId).maybeSingle(),
    supabase.from("coach_sites").select("published, show_prices, package_ids").eq("organization_id", organizationId).maybeSingle(),
  ]);
  return {
    connect: connectConfig().enabled && !!acc?.charges_enabled,
    onSite: !!site?.published && !!site.show_prices && site.package_ids.includes(packageId),
  };
}

export type BookingRow = {
  id: string; status: string; first_name: string; last_name: string; email: string; package_name: string; amount_cents: number; currency: string;
  billing: string; early_start_requested: boolean; client_id: string | null; contract_id: string | null; created_at: string; provisioned_at: string | null;
};

/** Letzte Online-Buchungen (Team mit Zahlungs- oder Vertragsrecht, per RLS). */
export async function loadRecentBookings(limit = 20): Promise<BookingRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("package_bookings")
    .select("id, status, first_name, last_name, email, package_name, amount_cents, currency, billing, early_start_requested, client_id, contract_id, created_at, provisioned_at")
    .in("status", ["provisioned", "failed"]).order("created_at", { ascending: false }).limit(limit);
  return (data ?? []) as BookingRow[];
}
