"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Luggage, Timer } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { DEFAULT_TRAVEL, TRAVEL_EQUIPMENT, type TravelEquipment } from "@/lib/workout/modes";

const KEY = "cw-travel-equipment";

/** Weitere Startoptionen für den Plantag: 15-Minuten-Version (N6) und Reise-Modus (N7). */
export function StartOptions({ base }: { base: string }) {
  const { t } = useT();
  const [gear, setGear] = useState<TravelEquipment[]>(DEFAULT_TRAVEL);
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as unknown;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- einmaliges Laden aus localStorage nach dem Mounten
      if (Array.isArray(saved)) setGear(saved.filter((x): x is TravelEquipment => (TRAVEL_EQUIPMENT as readonly string[]).includes(x)));
    } catch { /* ungültiger Eintrag: Standard behalten */ }
  }, []);
  const toggle = (g: TravelEquipment) => {
    const next = gear.includes(g) ? gear.filter((x) => x !== g) : [...gear, g];
    setGear(next);
    window.localStorage.setItem(KEY, JSON.stringify(next));
  };
  const list = ["bodyweight", ...gear.filter((g) => g !== "bodyweight")];

  return (
    <details className="group rounded-lg border border-line" data-testid="start-options">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm text-fg-2 [&::-webkit-details-marker]:hidden">
        {t("smart.training.moreOptions")}
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-4 border-t border-line p-3">
        <div className="space-y-1">
          <Link href={`${base}&kurz=1`} className={buttonClasses("secondary", "md", "w-full")} data-testid="start-short">
            <Timer className="size-4" aria-hidden />{t("smart.training.short.button")}
          </Link>
          <p className="text-xs text-fg-3">{t("smart.training.short.hint")}</p>
        </div>
        <div className="space-y-2" data-testid="travel-mode">
          <p className="flex items-center gap-2 text-sm font-medium"><Luggage className="size-4 text-gold" aria-hidden />{t("smart.training.travel.title")}</p>
          <p className="text-xs text-fg-3">{t("smart.training.travel.lead")}</p>
          <div className="flex flex-wrap gap-1.5">
            {TRAVEL_EQUIPMENT.map((g) => {
              const on = g === "bodyweight" || gear.includes(g);
              return (
                <button key={g} type="button" aria-pressed={on} disabled={g === "bodyweight"} onClick={() => toggle(g)} data-testid={`travel-${g}`}
                  className={cn("min-h-9 rounded-full border px-3 text-xs", on ? "border-gold bg-gold/15 text-gold" : "border-line text-fg-2 hover:border-gold")}>
                  {t(`training.equipments.${g}` as MessageKey)}
                </button>
              );
            })}
          </div>
          <Link href={`${base}&geraete=${list.join(",")}`} className={buttonClasses("secondary", "md", "w-full")} data-testid="start-travel">
            <Luggage className="size-4" aria-hidden />{t("smart.training.travel.start")}
          </Link>
        </div>
      </div>
    </details>
  );
}
