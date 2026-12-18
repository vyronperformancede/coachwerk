import { NextResponse, type NextRequest } from "next/server";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser, isSuperAdmin } from "@/server/auth";
import { loadTaxRows } from "@/server/admin-ops";
import { parseTaxPeriod, taxCsv } from "@/lib/admin-ops/tax-export";
import { rateLimit } from "@/lib/rate-limit";

const noStore = { "Cache-Control": "private, no-store" };

/** Steuer-Export (CSV) der bezahlten Plattform-Rechnungen eines Monats (?zeitraum=YYYY-MM) oder Jahres (?zeitraum=YYYY). Nur Super-Admin mit 2FA. */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401, headers: noStore });
  if (!(await isSuperAdmin())) return new NextResponse("Forbidden", { status: 403, headers: noStore });
  const supabase = await createClient();
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") return new NextResponse("Forbidden", { status: 403, headers: noStore });
  if (!rateLimit(`tax-export:${user.id}`, 20, 60_000)) return new NextResponse("Too Many Requests", { status: 429, headers: noStore });
  const period = parseTaxPeriod(request.nextUrl.searchParams.get("zeitraum"), new Date());
  if (!period) return new NextResponse("Bad Request", { status: 400, headers: noStore });
  const { t } = await getT();
  let rows;
  try { rows = await loadTaxRows(period); } catch { return new NextResponse("Error", { status: 500, headers: noStore }); }
  const h = (k: string) => t(`adminOps.tax.headers.${k}` as MessageKey);
  const csv = taxCsv(rows, ["date", "number", "stripe", "customer", "kind", "amount", "currency", "from", "to"].map(h),
    (k) => (k === "coach" || k === "personal" ? t(`adminOps.tax.kinds.${k}`) : k), t("adminOps.tax.total"));
  return new NextResponse(csv, {
    headers: {
      ...noStore,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${t("adminOps.tax.file", { period })}"`,
    },
  });
}
