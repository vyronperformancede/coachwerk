import "server-only";
import { createClient } from "@/lib/supabase/server";
import { connectConfig } from "@/lib/stripe";

/**
 * Bezahlte Termine sind nur buchbar, wenn Stripe Connect plattformweit freigeschaltet ist (STRIPE_CONNECT_ENABLED)
 * und die eigene Organisation Online-Zahlungen annehmen kann (Tariffunktion „payments“ + Stripe-Konto mit charges_enabled).
 */
export async function onlinePaymentsReady(organizationId: string): Promise<boolean> {
  if (!connectConfig().enabled) return false;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("org_online_payments_ready", { p_org: organizationId });
  return !error && data === true;
}

export async function orgCurrency(organizationId: string): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.from("organizations").select("currency").eq("id", organizationId).maybeSingle();
  return data?.currency ?? "EUR";
}
