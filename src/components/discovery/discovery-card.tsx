"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Compass, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { DISCOVERY_DISMISSED_KEY, type DiscoveryAudience, type DiscoveryItem } from "@/lib/discovery";

/**
 * N20: „Schon entdeckt?“ – eine Funktion des eigenen Tarifs, die noch nie genutzt wurde, mit einem Satz Nutzen.
 * „Kenne ich schon“ blendet sie auf diesem Gerät aus und zeigt die nächste.
 */
export function DiscoveryCard({ items, audience }: { items: DiscoveryItem[]; audience: DiscoveryAudience }) {
  const { t } = useT();
  const [dismissed, setDismissed] = useState<string[] | null>(null);
  useEffect(() => {
    let list: string[] = [];
    try { list = JSON.parse(localStorage.getItem(DISCOVERY_DISMISSED_KEY) ?? "[]"); } catch { /* leer lassen */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- einmaliges Laden aus localStorage nach dem Mounten
    setDismissed(Array.isArray(list) ? list : []);
  }, []);
  if (dismissed === null) return null;
  const item = items.find((i) => !dismissed.includes(`${audience}:${i.key}`));
  if (!item) return null;
  const base = audience === "client" ? "marketing.featuresSelf" : "marketing.features";
  const dismiss = () => {
    const next = [...dismissed, `${audience}:${item.key}`].slice(-50);
    localStorage.setItem(DISCOVERY_DISMISSED_KEY, JSON.stringify(next));
    setDismissed(next);
  };
  return (
    <section className="relative flex gap-3 rounded-[var(--radius-card)] border border-gold/40 bg-surface px-5 py-4" data-testid="discovery-card" data-key={item.key}>
      <Compass className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1 pr-6">
        <p className="text-xs font-medium uppercase tracking-wide text-gold">{t("smart.discovery.kicker")}</p>
        <p className="font-semibold">{t(`${base}.${item.key}.title` as MessageKey)}</p>
        <p className="text-sm text-fg-2">{t(`${base}.${item.key}.text` as MessageKey)}</p>
        <div className="flex flex-wrap items-center gap-x-4 pt-1">
          <Link href={item.href} className="inline-flex min-h-11 items-center text-sm font-medium text-gold hover:underline" data-testid="discovery-try">{t("smart.discovery.try")} →</Link>
          <button type="button" onClick={dismiss} className="inline-flex min-h-11 items-center text-sm text-fg-3 hover:text-fg" data-testid="discovery-known">{t("smart.discovery.known")}</button>
        </div>
      </div>
      <button type="button" onClick={dismiss} aria-label={t("smart.discovery.known")} className="absolute right-2 top-2 flex size-11 items-center justify-center rounded-lg text-fg-3 hover:text-fg">
        <X className="size-4" aria-hidden />
      </button>
    </section>
  );
}
