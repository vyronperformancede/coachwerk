import Link from "next/link";
import type { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { buttonClasses } from "@/components/ui/button";

type T = Awaited<ReturnType<typeof getT>>["t"];

/** Zeitraumwahl ohne JavaScript: Voreinstellungen als Links, individueller Zeitraum als GET-Formular. */
export function PeriodPicker({ basePath, presets, current, from, to, t, labelPrefix = "reports.presets" }: {
  basePath: string; presets: readonly string[]; current: string; from: string; to: string; t: T; labelPrefix?: string;
}) {
  return (
    <div className="space-y-3 print:hidden">
      <nav aria-label={t("reports.period")} className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <Link key={p} href={`${basePath}?zeitraum=${p}`} aria-current={current === p ? "true" : undefined}
            className={`inline-flex min-h-9 items-center rounded-full border px-3 text-sm ${current === p ? "border-gold text-gold" : "border-line text-fg-2 hover:border-fg-3"}`}>
            {t(`${labelPrefix}.${p}` as MessageKey)}
          </Link>
        ))}
      </nav>
      <form action={basePath} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="zeitraum" value="individuell" />
        <label className="text-sm text-fg-2">
          <span className="mb-1 block">{t("reports.from")}</span>
          <input type="date" name="von" defaultValue={from} required className="h-11 rounded-lg border border-line bg-bg-2 px-3 text-sm text-fg" />
        </label>
        <label className="text-sm text-fg-2">
          <span className="mb-1 block">{t("reports.to")}</span>
          <input type="date" name="bis" defaultValue={to} required className="h-11 rounded-lg border border-line bg-bg-2 px-3 text-sm text-fg" />
        </label>
        <button type="submit" className={buttonClasses("secondary")}>{t("reports.apply")}</button>
      </form>
    </div>
  );
}
