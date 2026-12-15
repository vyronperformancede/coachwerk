import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { toCsv } from "@/lib/csv";
import { buildDatevCsv, datevPeriod, encodeCp1252, invoiceBookings } from "@/lib/datev";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, getPermissions, getSessionUser } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { loadCorrectionsForExport, loadDatevSettings, loadInvoicesForExport } from "@/server/invoice-export";
import { rateLimit } from "@/lib/rate-limit";

const noStore = { "Cache-Control": "private, no-store" };
const query = z.object({
  format: z.enum(["datev", "csv"]),
  period: z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/),
  payments: z.enum(["0", "1"]).default("0"),
});

/**
 * Rechnungsexport je Monat oder (Wirtschafts-)Jahr:
 * - format=csv: Rechnungsliste (UTF-8, Semikolon) für Excel/Numbers und die eigene Buchhaltung
 * - format=datev: Buchungsstapel im DATEV-Format (EXTF 700, Windows-1252) für Steuerberatung bzw. DATEV Unternehmen online
 * Nur mit Recht „Zahlungen einsehen“; welche Rechnungen enthalten sind, bestimmt RLS.
 */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  const membership = user ? await getActiveMembership("staff") : null;
  if (!user || !membership) return new NextResponse("Unauthorized", { status: 401, headers: noStore });
  if (!(await getPermissions(membership.organizationId)).has("payments.view")) return new NextResponse("Forbidden", { status: 403, headers: noStore });
  if (!rateLimit(`invoice-export:${user.id}`, 20, 60_000)) return new NextResponse("Too Many Requests", { status: 429, headers: noStore });
  const parsed = query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return new NextResponse("Bad Request", { status: 400, headers: noStore });
  const { format, payments } = parsed.data;

  const [settings, tz] = await Promise.all([loadDatevSettings(membership.organizationId), loadOrgTz(membership.organizationId)]);
  const period = datevPeriod(parsed.data.period, settings.fiscalYearStart);
  if (!period) return new NextResponse("Bad Request", { status: 400, headers: noStore });
  const [invoices, corrections] = await Promise.all([loadInvoicesForExport(period.from, period.to, tz), loadCorrectionsForExport(period.from, period.to, tz)]);

  if (format === "csv") {
    const rows = invoices.filter((i) => i.issuedAt >= period.from && i.issuedAt <= period.to).map((i) => [
      i.number, i.issuedAt, i.recipient, i.description, (i.netCents / 100).toFixed(2).replace(".", ","), (i.taxRateBps / 100).toString().replace(".", ","),
      (i.taxCents / 100).toFixed(2).replace(".", ","), (i.grossCents / 100).toFixed(2).replace(".", ","), i.currency, i.status, i.paidAt ?? "", i.method ?? "",
      (i.refundedCents / 100).toFixed(2).replace(".", ","),
    ]);
    // Storno- und Korrekturbelege als eigene Zeilen mit negativen Beträgen
    const eur = (c: number) => (c / 100).toFixed(2).replace(".", ",");
    for (const c of corrections.filter((x) => x.issuedAt >= period.from && x.issuedAt <= period.to)) {
      rows.push([c.number, c.issuedAt, c.recipient, `${c.kind === "cancellation" ? "Storno" : "Erstattung"} zu ${c.invoiceNumber}: ${c.description}`,
        eur(-c.netCents), (c.taxRateBps / 100).toString().replace(".", ","), eur(-c.taxCents), eur(-c.grossCents), c.currency,
        c.kind === "cancellation" ? "storno" : "erstattung", "", c.method ?? "", ""]);
    }
    const csv = toCsv(["Rechnungsnummer", "Rechnungsdatum", "Empfänger", "Leistung", "Netto", "USt-Satz %", "USt", "Brutto", "Währung", "Status",
      "Bezahlt am", "Zahlart", "Erstattet"], rows);
    return new NextResponse(csv, {
      headers: { ...noStore, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="rechnungen-${parsed.data.period}.csv"` },
    });
  }

  if (!settings.consultantNumber || !settings.clientNumber) {
    return NextResponse.redirect(new URL(`/app/zahlungen/export?fehlt=datev&zeitraum=${parsed.data.period}`, request.nextUrl.origin), { status: 303, headers: noStore });
  }
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const csv = buildDatevCsv({
    consultantNumber: settings.consultantNumber, clientNumber: settings.clientNumber, accountLength: settings.accountLength, period,
    label: `Rechnungen ${parsed.data.period}`, exportedBy: profile?.full_name ?? "",
  }, invoiceBookings(invoices, settings.accounts, period, { payments: payments === "1" }, corrections));
  return new NextResponse(Buffer.from(encodeCp1252(csv)), {
    headers: {
      ...noStore, "Content-Type": "text/csv; charset=windows-1252",
      "Content-Disposition": `attachment; filename="EXTF_Buchungsstapel_${parsed.data.period}.csv"`,
    },
  });
}
