import "server-only";
import { createClient } from "@/lib/supabase/server";
import { dayInTz } from "@/lib/calendar";
import { defaultAccounts, type CorrectionForExport, type DatevAccounts, type DatevChart, type InvoiceForExport, type TaxMode } from "@/lib/datev";

/**
 * Ausgestellte Rechnungen eines Zeitraums für den Export (CSV bzw. DATEV). Lesen mit dem Nutzer-Client:
 * RLS liefert nur Zahlungen, die die Person sehen darf (payments.view; Coaches ggf. nur zugewiesene Kunden).
 */
export async function loadInvoicesForExport(from: string, to: string, tz: string): Promise<InvoiceForExport[]> {
  const supabase = await createClient();
  // Zeitzonenpuffer: Datum wird danach in der Zeitzone der Organisation bestimmt
  const a = new Date(Date.parse(`${from}T00:00:00Z`) - 86_400_000).toISOString();
  const b = new Date(Date.parse(`${to}T00:00:00Z`) + 2 * 86_400_000).toISOString();
  const { data } = await supabase.from("coaching_payments")
    .select("invoice_number, invoice_issued_at, invoice, description, amount_cents, currency, status, paid_at, method, refunded_cents")
    .not("invoice_number", "is", null)
    .or(`and(invoice_issued_at.gte.${a},invoice_issued_at.lt.${b}),and(paid_at.gte.${a},paid_at.lt.${b})`)
    .order("invoice_issued_at").limit(5000);
  return (data ?? []).map((p) => {
    const inv = (p.invoice ?? {}) as { recipient?: { name?: string }; items?: { description?: string }[]; netCents?: number; taxCents?: number; grossCents?: number; taxRateBps?: number; currency?: string };
    return {
      number: p.invoice_number!,
      issuedAt: dayInTz(new Date(p.invoice_issued_at!), tz),
      recipient: inv.recipient?.name ?? "",
      description: inv.items?.[0]?.description ?? p.description,
      grossCents: inv.grossCents ?? p.amount_cents,
      netCents: inv.netCents ?? p.amount_cents,
      taxCents: inv.taxCents ?? 0,
      taxRateBps: inv.taxRateBps ?? 0,
      currency: inv.currency ?? p.currency,
      status: p.status,
      paidAt: p.paid_at ? dayInTz(new Date(p.paid_at), tz) : null,
      method: p.method,
      refundedCents: p.refunded_cents,
    };
  });
}

/** Storno- und Korrekturbelege eines Zeitraums (RLS wie bei Forderungen). */
export async function loadCorrectionsForExport(from: string, to: string, tz: string): Promise<CorrectionForExport[]> {
  const supabase = await createClient();
  const a = new Date(Date.parse(`${from}T00:00:00Z`) - 86_400_000).toISOString();
  const b = new Date(Date.parse(`${to}T00:00:00Z`) + 2 * 86_400_000).toISOString();
  const { data } = await supabase.from("invoice_corrections")
    .select("number, kind, issued_at, gross_cents, net_cents, tax_cents, currency, document, coaching_payments(invoice_number, method, description)")
    .gte("issued_at", a).lt("issued_at", b).order("issued_at").limit(5000);
  return (data ?? []).map((c) => {
    const doc = (c.document ?? {}) as { recipient?: { name?: string }; items?: { description?: string }[]; taxRateBps?: number; refersTo?: { number?: string } };
    return {
      number: c.number, kind: c.kind, issuedAt: dayInTz(new Date(c.issued_at), tz),
      invoiceNumber: c.coaching_payments?.invoice_number ?? doc.refersTo?.number ?? "",
      recipient: doc.recipient?.name ?? "", description: doc.items?.[0]?.description ?? c.coaching_payments?.description ?? "",
      grossCents: c.gross_cents, netCents: c.net_cents, taxCents: c.tax_cents, taxRateBps: doc.taxRateBps ?? 0,
      currency: c.currency, method: c.coaching_payments?.method ?? null,
    };
  });
}

export interface DatevSettings {
  consultantNumber: number | null; clientNumber: number | null; chart: DatevChart; accountLength: number; fiscalYearStart: number;
  accounts: DatevAccounts; custom: Partial<Record<keyof DatevAccounts, number | null>>; taxMode: TaxMode; taxRateBps: number;
}

/** DATEV-Einstellungen inkl. Kontenvorbelegung (eigene Konten überschreiben die Vorbelegung). */
export async function loadDatevSettings(orgId: string): Promise<DatevSettings> {
  const supabase = await createClient();
  const { data: s } = await supabase.from("payment_settings").select("*").eq("organization_id", orgId).maybeSingle();
  const chart = (s?.datev_chart ?? "SKR03") as DatevChart;
  const taxMode = (s?.tax_mode ?? "standard") as TaxMode;
  const taxRateBps = s?.tax_rate_bps ?? 1900;
  const accountLength = s?.datev_account_length ?? 4;
  const defaults = defaultAccounts(chart, taxMode, taxRateBps, accountLength);
  const custom = { revenue: s?.datev_revenue_account ?? null, debtor: s?.datev_debtor_account ?? null, bank: s?.datev_bank_account ?? null, stripe: s?.datev_stripe_account ?? null };
  return {
    consultantNumber: s?.datev_consultant_number ?? null, clientNumber: s?.datev_client_number ?? null, chart, accountLength,
    fiscalYearStart: s?.datev_fiscal_year_start ?? 1, taxMode, taxRateBps, custom,
    accounts: {
      revenue: custom.revenue ?? defaults.revenue, debtor: custom.debtor ?? defaults.debtor,
      bank: custom.bank ?? defaults.bank, stripe: custom.stripe ?? defaults.stripe,
    },
  };
}
