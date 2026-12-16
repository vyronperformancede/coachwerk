import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadOrgTz } from "@/server/calendar";
import { loadChurnRadar } from "@/server/churn-radar";
import { dayInTz, zonedToUtc } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { addMonthsYm, buildCockpit, HISTORY_MONTHS, type Cockpit, type CockpitContract, type CockpitPayment, type RiskLevel } from "@/lib/revenue-cockpit";

const fullName = (c: { first_name: string; last_name: string | null } | null) => (c ? `${c.first_name} ${c.last_name ?? ""}`.trim() : "–");

/** Umsatz-Cockpit der Organisation (RLS begrenzt auf sichtbare Kunden, Verträge und Zahlungen). */
export async function loadRevenueCockpit(orgId: string): Promise<Cockpit> {
  const supabase = await createClient();
  const tz = await loadOrgTz(orgId);
  const today = dayInTz(new Date(requestTime()), tz);
  const firstMonth = addMonthsYm(today.slice(0, 7), -(HISTORY_MONTHS - 1));
  const since = (zonedToUtc(`${firstMonth}-01T00:00`, tz) ?? new Date(`${firstMonth}-01T00:00:00Z`)).toISOString();

  const [contractsRes, paidRes, openRes, packagesRes, clientsRes, radar] = await Promise.all([
    supabase.from("coaching_contracts")
      .select("id, client_id, package_id, title, status, billing, price_cents, currency, start_date, end_date, min_term_end, notice_days, trial_days, auto_renew, renewal_months, cancel_effective_date, sent_at, clients(first_name, last_name)")
      .eq("organization_id", orgId).in("status", ["pending", "active", "cancelled"]).limit(5000),
    supabase.from("coaching_payments")
      .select("client_id, contract_id, amount_cents, refunded_cents, currency, status, paid_at, due_date, clients(first_name, last_name)")
      .eq("organization_id", orgId).in("status", ["paid", "partially_refunded", "refunded"]).gte("paid_at", since).limit(20000),
    supabase.from("coaching_payments")
      .select("client_id, contract_id, amount_cents, refunded_cents, currency, status, paid_at, due_date, clients(first_name, last_name)")
      .eq("organization_id", orgId).in("status", ["open", "failed"]).limit(5000),
    supabase.from("coaching_packages").select("id, name, billing, price_cents, currency")
      .eq("organization_id", orgId).eq("is_active", true).is("archived_at", null),
    supabase.from("clients").select("id, first_name, last_name, status, coaching_start, created_at")
      .eq("organization_id", orgId).eq("status", "active").limit(5000),
    loadChurnRadar(orgId),
  ]);
  if (contractsRes.error || paidRes.error || openRes.error || packagesRes.error || clientsRes.error) throw new Error("revenue_cockpit_unavailable");

  const risk = new Map<string, RiskLevel>(radar.map((r) => [r.clientId, r.level]));
  const contracts: CockpitContract[] = (contractsRes.data ?? []).map((c) => ({
    id: c.id, clientId: c.client_id, clientName: fullName(c.clients), packageId: c.package_id, title: c.title,
    status: c.status, billing: c.billing, priceCents: c.price_cents, currency: c.currency, startDate: c.start_date,
    endDate: c.end_date, minTermEnd: c.min_term_end, noticeDays: c.notice_days, trialDays: c.trial_days,
    autoRenew: c.auto_renew, renewalMonths: c.renewal_months, cancelEffectiveDate: c.cancel_effective_date, sentAt: c.sent_at,
  }));
  const payments: CockpitPayment[] = [...(paidRes.data ?? []), ...(openRes.data ?? [])].map((p) => ({
    clientId: p.client_id, clientName: fullName(p.clients), contractId: p.contract_id, amountCents: p.amount_cents,
    refundedCents: p.refunded_cents, currency: p.currency, status: p.status,
    paidOn: p.paid_at ? dayInTz(new Date(p.paid_at), tz) : null, dueDate: p.due_date,
  }));
  return buildCockpit({
    today, contracts, payments,
    packages: (packagesRes.data ?? []).map((p) => ({ id: p.id, name: p.name, billing: p.billing, priceCents: p.price_cents, currency: p.currency })),
    clients: (clientsRes.data ?? []).map((c) => ({
      id: c.id, name: fullName(c), status: c.status, risk: risk.get(c.id) ?? null, since: c.coaching_start ?? c.created_at.slice(0, 10),
    })),
  });
}
