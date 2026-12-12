import { Check } from "lucide-react";

/** Nicht anklickbare Kennzeichnung des gebuchten Tarifs bzw. Abrechnungszeitraums (statt eines Buttons). */
export function CurrentPlanMarker({ label, className }: { label: string; className?: string }) {
  return (
    <span
      className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-gold/60 bg-gold/10 px-3 text-sm font-medium text-gold ${className ?? ""}`}
      data-current-plan
    >
      <Check className="size-4 shrink-0" aria-hidden />
      {label}
    </span>
  );
}
