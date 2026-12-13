"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { ALL_WIDGETS, type WidgetKey } from "@/lib/dashboard-widgets";
import { saveDashboardWidgetsAction } from "./dashboard-actions";

/** Widgets ein-/ausblenden und sortieren (Tastatur: Pfeil-Buttons). */
export function DashboardCustomizer({ active, available }: { active: WidgetKey[]; available: WidgetKey[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveDashboardWidgetsAction, initialState);
  const keep = useKeepForm(action, state);
  const rest = ALL_WIDGETS.filter((k) => available.includes(k) && !active.includes(k));
  const [order, setOrder] = useState<WidgetKey[]>([...active.filter((k) => available.includes(k)), ...rest]);
  const [shown, setShown] = useState<Set<WidgetKey>>(new Set(active));
  const move = (i: number, d: number) => setOrder((o) => {
    const n = [...o]; const j = i + d;
    if (j < 0 || j >= n.length) return o;
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });
  return (
    <details className="rounded-[var(--radius-card)] border border-line bg-surface">
      <summary className="cursor-pointer px-5 py-3 text-sm text-fg-2 hover:text-gold">{t("dashboard.customize.title")}</summary>
      <form {...keep} className="space-y-3 border-t border-line px-5 py-4">
        <FormError error={state.error} />
        {state.ok && <p role="status" className="text-sm text-success">{t("common.savedSuccess")}</p>}
        <p className="text-xs text-fg-3">{t("dashboard.customize.hint")}</p>
        <ul className="grid gap-1 sm:grid-cols-2">
          {order.map((k, i) => (
            <li key={k} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-1.5 text-sm">
              <label className="flex min-h-9 flex-1 cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-4 accent-[var(--cw-accent)]" checked={shown.has(k)}
                  onChange={(e) => setShown((s) => { const n = new Set(s); if (e.target.checked) n.add(k); else n.delete(k); return n; })} />
                {t(`dashboard.widgets.${k}`)}
              </label>
              {shown.has(k) && <input type="hidden" name="widget" value={k} />}
              <span className="flex gap-1">
                <button type="button" className="rounded p-1.5 text-fg-3 hover:text-gold disabled:opacity-30" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t("dashboard.customize.up", { name: t(`dashboard.widgets.${k}`) })}><ArrowUp className="size-4" aria-hidden /></button>
                <button type="button" className="rounded p-1.5 text-fg-3 hover:text-gold disabled:opacity-30" onClick={() => move(i, 1)} disabled={i === order.length - 1} aria-label={t("dashboard.customize.down", { name: t(`dashboard.widgets.${k}`) })}><ArrowDown className="size-4" aria-hidden /></button>
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={pending}>{t("common.save")}</Button>
          <Button type="submit" name="resetLayout" value="1" variant="ghost" disabled={pending}>{t("dashboard.customize.reset")}</Button>
        </div>
      </form>
    </details>
  );
}
