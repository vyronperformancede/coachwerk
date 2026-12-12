"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import type { OffFood } from "@/lib/nutrition/open-food-facts";
import { importOffFoodAction, offSearchAction } from "../actions";

/** Suche/Barcode-Import aus Open Food Facts (serverseitig, mit Quellenangabe). */
export function OffImport() {
  const { t } = useT();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<OffFood[]>([]);
  const [msg, setMsg] = useState<{ tone: "success" | "warning"; key: string } | null>(null);
  const [pending, start] = useTransition();
  const fmt = (v: number | null) => (v === null ? t("nutrition.unknown") : String(v));

  const search = () => start(async () => {
    setMsg(null);
    if (/^[0-9]{6,14}$/.test(q.trim())) {
      const r = await importOffFoodAction(q.trim());
      setMsg(r.ok ? { tone: "success", key: "nutrition.offImported" } : { tone: "warning", key: r.error ?? "errors.generic" });
      if (r.ok) router.refresh();
      return;
    }
    const r = await offSearchAction(q);
    if (r.ok) setItems(r.items); else { setItems([]); setMsg({ tone: "warning", key: r.error }); }
  });

  return (
    <Card className="mb-4 space-y-3 p-4">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
        <label htmlFor="off-q" className="sr-only">{t("nutrition.offSearch")}</label>
        <Input id="off-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`${t("nutrition.offSearch")} / ${t("nutrition.barcode")}`} />
        <Button type="submit" variant="secondary" loading={pending}>{t("nutrition.offSearch")}</Button>
      </form>
      {msg && <Alert tone={msg.tone}>{t(msg.key as MessageKey)}</Alert>}
      {items.length > 0 && (
        <ul className="divide-y divide-line">
          {items.map((f) => (
            <li key={f.barcode} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>
                <span className="block font-medium">{f.name}{f.brand ? ` · ${f.brand}` : ""}</span>
                <span className="block text-xs text-fg-3">{t("nutrition.per100", { unit: f.unit })}: {fmt(f.kcal)} kcal · {t("nutrition.abbr.protein")} {fmt(f.protein_g)} · {t("nutrition.abbr.carbs")} {fmt(f.carbs_g)} · {t("nutrition.abbr.fat")} {fmt(f.fat_g)}</span>
              </span>
              <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => {
                const r = await importOffFoodAction(f.barcode);
                setMsg(r.ok ? { tone: "success", key: "nutrition.offImported" } : { tone: "warning", key: r.error ?? "errors.generic" });
                if (r.ok) router.refresh();
              })}>{t("nutrition.offImport")}</Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-fg-3">{t("nutrition.offAttribution")}</p>
    </Card>
  );
}
