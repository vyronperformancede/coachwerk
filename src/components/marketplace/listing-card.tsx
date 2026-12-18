import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import type { MessageKey, TranslateFn } from "@/i18n/translate";
import { siteAssetUrl } from "@/lib/site";
import type { CoachListingCard } from "@/server/marketplace";
import { RatingSummary } from "./reviews";


/** Darstellung eines Steckbriefs (Nutzer-App und Prüfung im Super-Admin). */
export function ListingSummary({ listing, t, locale, full = false, children }: { listing: CoachListingCard; t: TranslateFn; locale: Locale; full?: boolean; children?: ReactNode }) {
  const photo = siteAssetUrl(listing.photoPath);
  const slots = listing.openSlots === 1 ? t("marketplace.finder.slotsOne") : t("marketplace.finder.slots", { count: listing.openSlots });
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-4">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- öffentliche Storage-URL, bereits als WebP optimiert
          <img src={photo} alt={t("marketplace.finder.photoAlt", { name: listing.name })} className="size-20 shrink-0 rounded-full object-cover" />
        ) : <div className="size-20 shrink-0 rounded-full bg-bg-2" aria-hidden />}
        <div className="min-w-0 space-y-1">
          <h2 className="font-semibold text-fg">{listing.name}</h2>
          {listing.headline && <p className="text-sm text-fg-2">{listing.headline}</p>}
          <p className="text-xs text-gold">{slots}</p>
          <RatingSummary avg={listing.ratingAvg} count={listing.ratingCount} t={t} locale={locale} />
        </div>
      </div>
      {full && listing.bio && <p className="whitespace-pre-line text-sm text-fg-2">{listing.bio}</p>}
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {listing.focusAreas.length > 0 && <div><dt className="text-fg-3">{t("marketplace.finder.focus")}</dt><dd>{listing.focusAreas.join(" · ")}</dd></div>}
        {listing.languages.length > 0 && <div><dt className="text-fg-3">{t("marketplace.finder.languages")}</dt><dd>{listing.languages.join(" · ")}</dd></div>}
        {listing.formats.length > 0 && <div><dt className="text-fg-3">{t("marketplace.finder.formats")}</dt><dd>{listing.formats.map((f) => t(`website.formatNames.${f}` as MessageKey)).join(" · ")}</dd></div>}
        {(listing.locationText || listing.city) && <div><dt className="text-fg-3">{t("marketplace.finder.location")}</dt><dd>{listing.locationText || listing.city}</dd></div>}
        {listing.priceFrom != null && <div><dt className="text-fg-3">{t("together.listingPrice.label")}</dt><dd>{t("together.quiz.priceFrom", { price: listing.priceFrom })}</dd></div>}
      </dl>
      {children}
    </div>
  );
}
