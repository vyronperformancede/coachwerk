import { Smartphone } from "lucide-react";
import { brand } from "@/config/brand";
import { cn } from "@/components/ui/cn";

/**
 * Link zur iPhone-App im App Store (Marketing-Seiten). In der App selbst nicht anzeigen
 * (Aufrufer prüft `isNativeAppRequest()`).
 */
export function AppStoreLink({ badge, note, className }: { badge: string; note: string; className?: string }) {
  return (
    <a href={brand.appStoreUrl} target="_blank" rel="noopener" data-testid="app-store-link"
      className={cn("inline-flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2.5 transition-colors hover:border-gold/60", className)}>
      <Smartphone className="size-6 shrink-0 text-gold" aria-hidden />
      <span className="flex flex-col leading-tight">
        <span className="text-xs text-fg-3">{note}</span>
        <span className="text-sm font-semibold">{badge}</span>
      </span>
    </a>
  );
}
