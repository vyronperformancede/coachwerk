import { Quote } from "lucide-react";
import { getT } from "@/i18n/server";
import type { GalleryEntry } from "@/server/site";

/** Erfolgs-Galerie auf der Coach-Website: nur Einträge mit Website-Freigabe der Kunden, ohne Fotos. */
export async function SuccessGallery({ entries, org }: { entries: GalleryEntry[]; org: string }) {
  const { t, locale } = await getT();
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, signDisplay: "exceptZero" });
  return (
    <section aria-labelledby="gallery" className="space-y-3" data-testid="site-gallery">
      <h2 id="gallery" className="text-xl font-semibold">{t("coachGrowth.public.galleryTitle")}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {entries.map((e, i) => (
          <figure key={i} className="flex flex-col rounded-[var(--radius-card)] border border-line bg-surface p-5">
            {(e.kg != null || e.weeks != null) && (
              <dl className="mb-3 flex flex-wrap gap-x-6 gap-y-2">
                {e.kg != null && (
                  <div><dt className="text-xs text-fg-3">{t("coachGrowth.public.kg")}</dt><dd className="text-2xl font-semibold tabular-nums text-gold">{nf.format(e.kg)} kg</dd></div>
                )}
                {e.weeks != null && (
                  <div><dt className="text-xs text-fg-3">{t("coachGrowth.public.weeks")}</dt><dd className="text-2xl font-semibold tabular-nums">{e.weeks}</dd></div>
                )}
                {e.workouts != null && e.workouts > 0 && (
                  <div><dt className="text-xs text-fg-3">{t("coachGrowth.public.workouts")}</dt><dd className="text-2xl font-semibold tabular-nums">{e.workouts}</dd></div>
                )}
              </dl>
            )}
            {e.quote && (
              <blockquote className="flex gap-2 text-sm text-fg"><Quote className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden /><span>{e.quote}</span></blockquote>
            )}
            <figcaption className="mt-auto pt-3 text-sm font-medium text-gold">{e.name ?? t("coachGrowth.public.anonymous")}</figcaption>
          </figure>
        ))}
      </div>
      <p className="text-xs text-fg-3">{t("coachGrowth.public.galleryNote", { org })}</p>
    </section>
  );
}
