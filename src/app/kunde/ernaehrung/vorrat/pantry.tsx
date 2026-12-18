"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { Badge } from "@/components/ui/feedback";
import { addPantryAction, removePantryAction } from "../werkzeuge/actions";

export interface PantryRow { id: string; name: string; quantity: number | null; unit: string | null; best_before: string | null; daysLeft: number | null }

export function PantryView({ items }: { items: PantryRow[] }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("");
  const [bestBefore, setBestBefore] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = () => start(async () => {
    setError(null);
    const q = Number(quantity.replace(",", "."));
    const r = await addPantryAction({ name, quantity: quantity && q > 0 ? q : null, unit: unit || null, bestBefore: bestBefore || null });
    if (!r.ok) { setError(r.error); return; }
    setName(""); setQuantity(""); setUnit(""); setBestBefore("");
    router.refresh();
  });
  const remove = (id: string) => start(async () => {
    const r = await removePantryAction(id);
    if (!r.ok) setError(r.error); else router.refresh();
  });
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
  return (
    <div className="space-y-4">
      <Card>
        <CardBody>
          <form className="grid gap-2 sm:grid-cols-[1fr_5rem_5rem_9.5rem_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); submit(); }} data-testid="pantry-form">
            <label className="text-sm"><span className="mb-1 block text-fg-2">{t("nutriTools.pantry.name")}</span>
              <Input value={name} required maxLength={80} placeholder={t("nutriTools.pantry.namePlaceholder")} onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="grid grid-cols-2 gap-2 sm:contents">
              <label className="text-sm"><span className="mb-1 block text-fg-2">{t("nutriTools.pantry.quantity")}</span>
                <Input inputMode="decimal" value={quantity} maxLength={8} onChange={(e) => setQuantity(e.target.value)} />
              </label>
              <label className="text-sm"><span className="mb-1 block text-fg-2">{t("nutriTools.pantry.unit")}</span>
                <Input value={unit} maxLength={12} placeholder={t("nutriTools.pantry.unitPlaceholder")} onChange={(e) => setUnit(e.target.value)} />
              </label>
            </div>
            <label className="text-sm"><span className="mb-1 block text-fg-2">{t("nutriTools.pantry.bestBefore")}</span>
              <Input type="date" value={bestBefore} onChange={(e) => setBestBefore(e.target.value)} />
            </label>
            <Button type="submit" loading={pending}>{t("nutriTools.pantry.add")}</Button>
          </form>
          {error && <p className="mt-2 text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
        </CardBody>
      </Card>
      {items.length === 0 ? <p className="text-sm text-fg-2">{t("nutriTools.pantry.empty")}</p> : (
        <Card>
          <p className="border-b border-line px-4 py-2 text-xs text-fg-3">{t("nutriTools.pantry.count", { n: items.length })}</p>
          <ul className="divide-y divide-line" data-testid="pantry-list">
            {items.map((i) => (
              <li key={i.id} className="flex items-center gap-2 py-1 pl-4 pr-1">
                <span className="min-w-0 flex-1 py-1.5">
                  <span className="block break-words text-sm">{i.name}{i.quantity != null && <span className="ml-1 tabular-nums text-fg-2">· {i.quantity.toLocaleString(locale)} {i.unit ?? ""}</span>}</span>
                  {i.best_before && (
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-fg-3">
                      {fmt(i.best_before)}
                      {i.daysLeft != null && i.daysLeft < 0 && <Badge tone="danger">{t("nutriTools.pantry.expired")}</Badge>}
                      {i.daysLeft != null && i.daysLeft >= 0 && i.daysLeft <= 3 && <Badge tone="warning">{t("nutriTools.pantry.soon")}</Badge>}
                      {i.daysLeft != null && i.daysLeft > 3 && i.daysLeft <= 14 && <span>{t("nutriTools.pantry.days", { n: i.daysLeft })}</span>}
                    </span>
                  )}
                </span>
                <Button size="sm" variant="ghost" aria-label={`${t("nutriTools.pantry.remove")}: ${i.name}`} disabled={pending} onClick={() => remove(i.id)}>
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
