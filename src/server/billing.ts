import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";

export const FEATURES = ["core", "nutrition", "templates", "automations", "reports", "calendar", "crm", "analytics", "team", "branding", "finance", "payments", "custom_automations", "integrations", "lab_values", "cycle_tracking"] as const;
export type Feature = (typeof FEATURES)[number];

export interface Entitlements {
  active: boolean; status: string; plan?: string; planName?: string; trialEnd?: string | null; currentPeriodEnd?: string | null;
  cancelAtPeriodEnd?: boolean; interval?: "month" | "year" | null; hasStripe?: boolean; manualGrant?: boolean; manualUntil?: string | null; features: string[];
  maxActiveClients: number | null; unlimitedClients?: boolean; maxStaff: number | null; unlimitedStaff?: boolean; storageMb: number | null; unlimitedStorage?: boolean;
  videoStorageMb: number | null; unlimitedVideoStorage?: boolean; aiRequestsMonth: number | null; unlimitedAiRequests?: boolean;
  apiRequestsDay: number | null; unlimitedApiRequests?: boolean;
  usage: { activeClients: number; staff: number; storageBytes: number; videoStorageBytes: number; aiRequestsMonth: number; apiRequestsToday: number };
}

export const loadEntitlements = cache(async (orgId: string): Promise<Entitlements | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_entitlements", { p_org: orgId });
  return error ? null : (data as unknown as Entitlements);
});

/** Modul nur mit passendem Tarif (serverseitig). Ohne Freischaltung Weiterleitung zur Abo-Seite. */
export async function requireFeature(feature: Feature) {
  const ctx = await requireStaff();
  const e = await loadEntitlements(ctx.membership.organizationId);
  if (!e?.features.includes(feature)) redirect(`/app/einstellungen/abo?funktion=${feature}`);
  return ctx;
}

export async function loadPlans() {
  const supabase = await createClient();
  const { data } = await supabase.from("subscription_plans").select("id, key, name, description, max_active_clients, max_staff, storage_mb, video_storage_mb, api_requests_day, features, contact_sales, sort, plan_prices(id, interval, amount_cents, currency, stripe_price_id, is_active)")
    .is("archived_at", null).order("sort");
  return data ?? [];
}

export async function loadBillingInvoices(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("billing_invoices").select("id, number, status, amount_due, amount_paid, currency, hosted_invoice_url, invoice_pdf, period_start, period_end, created_at")
    .eq("organization_id", orgId).order("created_at", { ascending: false }).limit(50);
  return data ?? [];
}

/** Tarif-Funktionen der Organisation (für Teammitglieder und Kunden; steuert sichtbare Module). */
export const loadOrgFeatures = cache(async (orgId: string): Promise<Set<string>> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_org_features", { p_org: orgId });
  return new Set(data ?? []);
});
