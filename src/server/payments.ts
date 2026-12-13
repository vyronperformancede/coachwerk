import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type PaymentStatus = Database["public"]["Enums"]["payment_status"];
export type PaymentMethod = Database["public"]["Enums"]["payment_method"];
export const PAYMENT_METHODS: PaymentMethod[] = ["bank_transfer", "cash", "card_terminal", "paypal", "other"];

export interface InvoiceSnapshot {
  number: string; issuedAt: string; dueDate: string | null; currency: string;
  issuer: { name: string; address: string; postalCode: string; city: string; country: string | null; vatId: string | null; taxNumber: string | null };
  recipient: { name: string; address: string; postalCode: string; city: string; country: string; clientNumber: number };
  items: { description: string; quantity: number; amountCents: number }[];
  servicePeriod: { start: string | null; end: string | null };
  taxMode: "standard" | "small_business" | "none"; taxRateBps: number; netCents: number; taxCents: number; grossCents: number;
  bank: { holder: string | null; iban: string; bic: string | null; bankName: string | null } | null;
  footer: string | null;
}

const LIST = "id, client_id, contract_id, description, amount_cents, currency, due_date, status, method, paid_at, refunded_cents, invoice_number, checkout_url, checkout_expires_at, created_at, clients(first_name, last_name)";

export async function loadPayments(opts: { clientId?: string; statuses?: PaymentStatus[]; overdueBefore?: string; contractId?: string; limit?: number } = {}) {
  const supabase = await createClient();
  let q = supabase.from("coaching_payments").select(LIST).order("created_at", { ascending: false }).limit(opts.limit ?? 500);
  if (opts.clientId) q = q.eq("client_id", opts.clientId);
  if (opts.contractId) q = q.eq("contract_id", opts.contractId);
  if (opts.statuses) q = q.in("status", opts.statuses);
  if (opts.overdueBefore) q = q.lt("due_date", opts.overdueBefore);
  const { data } = await q;
  return data ?? [];
}

export async function loadPayment(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("coaching_payments")
    .select("*, clients(first_name, last_name, client_number, email), coaching_contracts(title)")
    .eq("id", id).maybeSingle();
  return data;
}

/** Storno- oder Korrekturbeleg (Snapshot wie die Rechnung, Beträge negativ, mit Verweis auf die Originalrechnung). */
export interface CorrectionSnapshot extends Omit<InvoiceSnapshot, "dueDate" | "bank"> {
  kind: "cancellation" | "refund";
  refersTo: { number: string; issuedAt: string };
}

/** Storno- und Korrekturbelege einer Forderung (RLS: Team mit Zahlungsrecht und die eigene Kundin/der eigene Kunde). */
export async function loadCorrections(paymentId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("invoice_corrections")
    .select("id, kind, number, issued_at, gross_cents, currency, document").eq("payment_id", paymentId).order("issued_at");
  return data ?? [];
}

export async function loadCorrection(paymentId: string, correctionId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("invoice_corrections").select("id, client_id, document").eq("payment_id", paymentId).eq("id", correctionId).maybeSingle();
  return data;
}

export async function loadPaymentSettings(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("payment_settings").select("*").eq("organization_id", orgId).maybeSingle();
  return data;
}

export async function loadPaymentAccount(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("payment_accounts").select("stripe_account_id, charges_enabled, payouts_enabled, details_submitted").eq("organization_id", orgId).maybeSingle();
  return data;
}

export async function loadPaymentStats(orgId: string, from: string, to: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("payment_stats", { p_org: orgId, p_from: from, p_to: to });
  return data as { openCents: number; openCount: number; overdueCount: number; overdueCents: number; failedCount: number; paidCents: number; refundedCents: number } | null;
}

/** Letzte Rechnungsanschrift eines Kunden als Vorbelegung. */
export async function loadLastRecipient(clientId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("coaching_payments").select("invoice").eq("client_id", clientId).not("invoice", "is", null)
    .order("invoice_issued_at", { ascending: false }).limit(1).maybeSingle();
  return (data?.invoice as unknown as InvoiceSnapshot | null)?.recipient ?? null;
}

export function isOverdue(p: { status: string; due_date: string | null }, today: string) {
  return p.status === "open" && !!p.due_date && p.due_date < today;
}
