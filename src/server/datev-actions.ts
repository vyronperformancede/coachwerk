"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

const optionalInt = (min: number, max: number) =>
  z.union([z.literal(""), z.coerce.number().int().min(min).max(max)]).transform((v) => (v === "" ? null : v));

/** Kontierungsangaben für den DATEV-Export (nur mit Recht „Zahlungen verwalten“; RLS prüft zusätzlich). */
export async function saveDatevSettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("payments.manage");
  const parsed = z.object({
    consultant: optionalInt(1001, 9999999),
    client: optionalInt(1, 99999),
    chart: z.enum(["SKR03", "SKR04"]),
    accountLength: z.coerce.number().int().min(4).max(8),
    fiscalYearStart: z.coerce.number().int().min(1).max(12),
    revenue: optionalInt(1, 999999999),
    debtor: optionalInt(1, 999999999),
    bank: optionalInt(1, 999999999),
    stripe: optionalInt(1, 999999999),
  }).safeParse({
    consultant: form.get("consultant") ?? "", client: form.get("client") ?? "", chart: form.get("chart"), accountLength: form.get("accountLength") ?? 4,
    fiscalYearStart: form.get("fiscalYearStart") ?? 1, revenue: form.get("revenue") ?? "", debtor: form.get("debtor") ?? "", bank: form.get("bank") ?? "",
    stripe: form.get("stripe") ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = "errors.validation";
    return { error: "errors.validation", fieldErrors };
  }
  const p = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("payment_settings").upsert({
    organization_id: membership.organizationId, datev_consultant_number: p.consultant, datev_client_number: p.client, datev_chart: p.chart,
    datev_account_length: p.accountLength, datev_fiscal_year_start: p.fiscalYearStart, datev_revenue_account: p.revenue, datev_debtor_account: p.debtor,
    datev_bank_account: p.bank, datev_stripe_account: p.stripe,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/zahlungen/export");
  return { ok: true, message: "bizTools.datev.saved" };
}
