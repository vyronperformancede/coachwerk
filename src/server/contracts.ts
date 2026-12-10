import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { formatDate, formatMoney } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { TranslateFn, MessageKey } from "@/i18n/translate";
import { renderContract, type ContractVars } from "@/lib/contracts";

export type ContractStatus = Database["public"]["Enums"]["contract_status"];
export type BillingInterval = Database["public"]["Enums"]["billing_interval"];
export const BILLING: BillingInterval[] = ["monthly", "quarterly", "yearly", "one_time"];
export type ContractRow = Database["public"]["Tables"]["coaching_contracts"]["Row"];

const LIST = "id, client_id, title, status, billing, price_cents, currency, start_date, end_date, cancel_effective_date, sent_at, accepted_at, created_at, clients(first_name, last_name)";

export async function loadContracts(opts: { clientId?: string; statuses?: ContractStatus[] } = {}) {
  const supabase = await createClient();
  let q = supabase.from("coaching_contracts").select(LIST).order("created_at", { ascending: false }).limit(500);
  if (opts.clientId) q = q.eq("client_id", opts.clientId);
  if (opts.statuses) q = q.in("status", opts.statuses);
  const { data } = await q;
  return data ?? [];
}

export async function loadContract(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("coaching_contracts").select("*, clients(first_name, last_name, email), coaching_packages(name), leads(first_name, last_name)").eq("id", id).maybeSingle();
  if (!data) return null;
  const { data: events } = await supabase.from("contract_events").select("id, kind, details, actor_id, created_at").eq("contract_id", id).order("created_at");
  return { ...data, events: events ?? [] };
}

export async function loadPackages(includeArchived = false) {
  const supabase = await createClient();
  let q = supabase.from("coaching_packages").select("*").order("name");
  if (!includeArchived) q = q.is("archived_at", null);
  const { data } = await q;
  return data ?? [];
}

export async function loadPackage(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("coaching_packages").select("*").eq("id", id).maybeSingle();
  return data;
}

/** Anzahl laufender bzw. offener Verträge je Paket (für Limits). */
export async function loadPackageUsage() {
  const supabase = await createClient();
  const { data } = await supabase.from("coaching_contracts").select("package_id").in("status", ["pending", "active", "cancelled"]).not("package_id", "is", null).limit(5000);
  const usage = new Map<string, number>();
  for (const r of data ?? []) usage.set(r.package_id!, (usage.get(r.package_id!) ?? 0) + 1);
  return usage;
}

export async function loadTemplates(includeArchived = false) {
  const supabase = await createClient();
  let q = supabase.from("contract_templates").select("*").order("name");
  if (!includeArchived) q = q.is("archived_at", null);
  const { data } = await q;
  return data ?? [];
}

export async function loadTemplate(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("contract_templates").select("*").eq("id", id).maybeSingle();
  return data;
}

export async function loadOrgForContract(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("organizations").select("name, legal_name, address_line1, postal_code, city, country, currency, locale").eq("id", orgId).maybeSingle();
  return data;
}

export function priceLabel(c: { price_cents: number | null; currency: string; billing: BillingInterval }, t: TranslateFn, locale: Locale) {
  if (c.price_cents == null) return t("contracts.priceIndividual");
  return `${formatMoney(c.price_cents, locale, c.currency)} · ${t(`contracts.billing.${c.billing}` as MessageKey)}`;
}

/** Vertragstext aus Vorlage und Vertragsdaten erzeugen (Vorschau und Versand verwenden dieselbe Funktion). */
export function buildContractText(
  template: string | null,
  c: Pick<ContractRow, "title" | "billing" | "price_cents" | "currency" | "start_date" | "end_date" | "min_term_end" | "notice_days" | "trial_days" | "auto_renew" | "renewal_months" | "services" | "individual_terms">,
  ctx: { client: string; clientFirst: string; org: NonNullable<Awaited<ReturnType<typeof loadOrgForContract>>> | null; coach: string; packageName: string | null; today: string },
  t: TranslateFn, locale: Locale,
): string {
  const vars: ContractVars = {
    kunde: ctx.client,
    kunde_vorname: ctx.clientFirst,
    organisation: ctx.org?.legal_name || ctx.org?.name || "",
    anbieter_adresse: [ctx.org?.address_line1, [ctx.org?.postal_code, ctx.org?.city].filter(Boolean).join(" ")].filter(Boolean).join(", "),
    coach: ctx.coach,
    paket: ctx.packageName ?? c.title,
    leistungen: c.services.length ? c.services.map((s) => `– ${s}`).join("\n") : t("contracts.noTerms"),
    preis: c.price_cents == null ? t("contracts.priceIndividual") : formatMoney(c.price_cents, locale, c.currency),
    zahlungsweise: t(`contracts.billing.${c.billing}` as MessageKey),
    start: formatDate(c.start_date, locale),
    ende: c.end_date ? formatDate(c.end_date, locale) : t("contracts.unlimited"),
    mindestlaufzeit_ende: c.min_term_end ? formatDate(c.min_term_end, locale) : t("contracts.noTerms"),
    kuendigungsfrist: t("contracts.noticeDays", { n: c.notice_days }),
    testphase: c.trial_days ? t("contracts.trialDays", { n: c.trial_days }) : t("contracts.noTrial"),
    verlaengerung: c.auto_renew && c.renewal_months ? t("contracts.renewal", { n: c.renewal_months }) : t("contracts.noRenewal"),
    individuelle_vereinbarungen: c.individual_terms?.trim() || t("contracts.noTerms"),
    datum: formatDate(ctx.today, locale),
  };
  if (template) return renderContract(template, vars);
  return [
    c.title, "",
    `${t("contracts.fields.client")}: ${vars.kunde}`, `${vars.organisation}${vars.anbieter_adresse ? `, ${vars.anbieter_adresse}` : ""}`, "",
    `${t("contracts.fields.price")}: ${vars.preis} (${vars.zahlungsweise})`,
    `${t("contracts.fields.start")}: ${vars.start}`, `${t("contracts.fields.end")}: ${vars.ende}`,
    `${t("contracts.fields.minTermEnd")}: ${vars.mindestlaufzeit_ende}`, `${t("contracts.fields.notice")}: ${vars.kuendigungsfrist}`,
    `${t("contracts.fields.trial")}: ${vars.testphase}`, `${t("contracts.fields.autoRenew")}: ${vars.verlaengerung}`, "",
    `${t("contracts.fields.services")}:`, vars.leistungen!, "", `${t("contracts.fields.terms")}:`, vars.individuelle_vereinbarungen!, "", vars.datum!,
  ].join("\n");
}
