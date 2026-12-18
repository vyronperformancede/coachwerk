import { Download } from "lucide-react";
import { getT } from "@/i18n/server";
import { intlTag } from "@/i18n/config";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { buttonClasses } from "@/components/ui/button";
import { recentMonths } from "@/lib/admin-ops/tax-export";

/** Steuer-Export: Monat oder Jahr wählen, CSV herunterladen (ohne JavaScript). */
export async function TaxExportCard() {
  const { t, locale } = await getT();
  const now = new Date();
  const months = recentMonths(now, 24);
  const fmt = new Intl.DateTimeFormat(intlTag(locale), { month: "long", year: "numeric", timeZone: "UTC" });
  const years = Array.from(new Set(months.map((m) => m.slice(0, 4))));
  return (
    <Card data-testid="tax-export">
      <CardHeader title={t("adminOps.tax.title")} description={t("adminOps.tax.lead")} />
      <CardBody className="space-y-3">
        <form method="get" action="/admin/umsatz/steuer-export" className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">
            <span className="text-fg-2">{t("adminOps.tax.month")}</span>
            <Select name="zeitraum" defaultValue={months[1] ?? months[0]} className="min-w-56">
              {months.map((m) => <option key={m} value={m}>{fmt.format(new Date(`${m}-01T00:00:00Z`))}</option>)}
              {years.map((y) => <option key={y} value={y}>{t("adminOps.tax.year", { year: y })}</option>)}
            </Select>
          </label>
          <button type="submit" className={buttonClasses("secondary")}><Download aria-hidden className="size-4" />{t("adminOps.tax.download")}</button>
        </form>
        <p className="text-xs text-fg-3">{t("adminOps.tax.note")}</p>
      </CardBody>
    </Card>
  );
}
