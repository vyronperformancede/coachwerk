import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatMicro, MICROS, sumMicros, type Micros } from "@/lib/nutrition/micros";

/** Mikronährstoffe als Tabelle. Nur vorhandene Angaben werden summiert; Fehlstellen werden ausgewiesen, nie geschätzt. */
export async function MicroTable({ items, title }: { items: { micros: Micros; grams: number }[]; title?: string }) {
  const { t } = await getT();
  const totals = sumMicros(items);
  const known = MICROS.filter((m) => totals.values[m.key] !== undefined);
  return (
    <details className="rounded-lg border border-line p-3 text-sm" data-testid="micro-table">
      <summary className="cursor-pointer font-medium">{title ?? t("nutritionExt.micros.title")}</summary>
      {!items.length || !known.length ? <p className="mt-2 text-fg-3">{t("nutritionExt.micros.noData")}</p> : (
        <>
          <table className="mt-2 w-full">
            <tbody className="divide-y divide-line">
              {known.map((m) => {
                const missing = totals.missing[m.key] ?? 0;
                return (
                  <tr key={m.key}>
                    <td className="py-1 pr-2">{t(`nutritionExt.micros.names.${m.key}` as MessageKey)}</td>
                    <td className="py-1 pr-2 text-right tabular-nums">{formatMicro(totals.values[m.key]!)} {m.unit}</td>
                    <td className="py-1 text-right text-xs text-warning">{missing ? t("nutritionExt.micros.missing", { count: missing, total: totals.items }) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-fg-3">{t("nutritionExt.micros.note")}</p>
        </>
      )}
    </details>
  );
}
