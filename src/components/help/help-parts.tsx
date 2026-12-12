import Link from "next/link";
import Image from "next/image";
import { ChevronRight, Lightbulb } from "lucide-react";
import type { HelpArticleMeta } from "@/content/help";
import { cn } from "@/components/ui/cn";

/** Brotkrumen: Hilfe-Center › Bereich › Artikel */
export function HelpCrumbs({ items, label }: { items: { href?: string; label: string }[]; label: string }) {
  return (
    <nav aria-label={label} className="mb-6 text-sm text-fg-3">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3.5" aria-hidden />}
            {it.href ? <Link href={it.href} className="hover:text-fg">{it.label}</Link> : <span aria-current="page" className="text-fg-2">{it.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Nummerierte Schritte mit goldenen Ziffern. */
export function HelpSteps({ steps }: { steps: string[] }) {
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li key={i} className="flex gap-3">
          <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gold text-sm font-semibold text-on-gold">{i + 1}</span>
          <span className="pt-0.5 text-base leading-relaxed">{s}</span>
        </li>
      ))}
    </ol>
  );
}

export function HelpTips({ title, tips }: { title: string; tips: string[] }) {
  return (
    <aside className="rounded-xl border border-gold/30 bg-gold/5 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-gold"><Lightbulb className="size-4" aria-hidden /> {title}</p>
      <ul className="mt-2 space-y-1.5 text-sm text-fg-2">{tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </aside>
  );
}

/** Screenshot: Smartphone-Aufnahmen schmal mit Rahmen, Desktop-Aufnahmen breit. */
export function HelpShot({ src, alt, device, priority }: { src: string; alt: string; device: NonNullable<HelpArticleMeta["shot"]>["device"]; priority?: boolean }) {
  const mobile = device === "mobile";
  return (
    <figure className={cn("overflow-hidden border border-line bg-bg-2", mobile ? "mx-auto w-full max-w-[300px] rounded-[1.75rem] p-1.5" : "rounded-xl")}>
      {/* Klick öffnet das Bild in voller Größe */}
      <a href={src} target="_blank" rel="noopener" className="block cursor-zoom-in">
      <Image src={src} alt={alt} width={mobile ? 390 : 1440} height={mobile ? 844 : 900}
        unoptimized priority={priority} className={cn("block h-auto w-full", mobile && "rounded-[1.4rem]")} />
      </a>
    </figure>
  );
}
