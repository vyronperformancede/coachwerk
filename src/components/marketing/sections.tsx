import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { getSiteVisitor } from "@/server/site-visitor";

export function PageIntro({ title, intro, children }: { title: string; intro?: string; children?: ReactNode }) {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-8 pt-12 sm:pt-16">
      <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      {intro && <p className="mt-4 max-w-2xl text-lg text-fg-2">{intro}</p>}
      {children}
    </section>
  );
}

/** Aufzählung aus einem |-getrennten Übersetzungstext. */
export function CheckList({ items, className }: { items: string; className?: string }) {
  return (
    <ul className={className ?? "space-y-2"}>
      {items.split("|").map((item) => (
        <li key={item} className="flex gap-2 text-sm text-fg-2"><Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden /><span>{item}</span></li>
      ))}
    </ul>
  );
}

/** Aufruf zur Registrierung; für angemeldete Nutzer ausgeblendet. */
export async function CtaBand({ title, text, cta, href = "/registrieren" }: { title: string; text: string; cta: string; href?: string }) {
  if (href === "/registrieren" && (await getSiteVisitor()).member) return null;
  return (
    <section className="border-t border-line bg-bg-2 py-14">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-1 text-fg-2">{text}</p>
        </div>
        <ButtonLink href={href} size="lg">{cta}</ButtonLink>
      </div>
    </section>
  );
}

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
