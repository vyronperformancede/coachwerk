import { Fragment, type ReactNode } from "react";
import { Star } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { formatDate } from "@/i18n/format";
import type { TranslateFn } from "@/i18n/translate";
import type { CoachReview } from "@/server/marketplace";
import { cn } from "@/components/ui/cn";

/** Sternanzeige (nur Darstellung): ganze Sterne, der genaue Wert steht als Zahl daneben. */
export function Stars({ value, t, size = "sm" }: { value: number; t: TranslateFn; size?: "sm" | "md" }) {
  const full = Math.round(value);
  const cls = size === "md" ? "size-5" : "size-4";
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={t("marketplace.reviews.starsLabel", { count: String(value).replace(".", ",") })}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden className={cn(cls, i <= full ? "fill-gold text-gold" : "text-fg-3")} />
      ))}
    </span>
  );
}

/** Durchschnitt und Anzahl, z. B. in der Coach-Liste. */
export function RatingSummary({ avg, count, t, locale }: { avg: number | null | undefined; count: number | undefined; t: TranslateFn; locale: Locale }) {
  if (!count || avg == null) return <p className="text-xs text-fg-3">{t("marketplace.reviews.none")}</p>;
  const avgText = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(avg);
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm" data-testid="rating-summary">
      <Stars value={avg} t={t} />
      <span className="font-medium">{avgText}</span>
      <span className="text-fg-3">{count === 1 ? t("marketplace.reviews.countOne") : t("marketplace.reviews.count", { count })}</span>
    </p>
  );
}

/**
 * Sterneingabe ohne JavaScript: Radio-Buttons in umgekehrter Reihenfolge, damit `peer-checked` alle Sterne
 * bis zum gewählten füllt. Pflichtfeld, per Tastatur mit Pfeiltasten bedienbar.
 */
export function StarInput({ name, defaultValue, legend, t }: { name: string; defaultValue?: number; legend: string; t: TranslateFn }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex w-fit flex-row-reverse justify-end gap-1 py-1">
        {[5, 4, 3, 2, 1].map((v) => (
          <Fragment key={v}>
            <input type="radio" id={`${name}-${v}`} name={name} value={v} defaultChecked={defaultValue === v} required className="peer sr-only" />
            <label htmlFor={`${name}-${v}`} title={t("marketplace.reviews.form.ratingValue", { count: v })}
              className="cursor-pointer rounded p-1 text-fg-3 hover:text-gold peer-checked:text-gold peer-focus-visible:outline-2 peer-focus-visible:outline-gold">
              <Star aria-hidden className="size-8 fill-current" />
              <span className="sr-only">{t("marketplace.reviews.form.ratingValue", { count: v })}</span>
            </label>
          </Fragment>
        ))}
      </div>
    </fieldset>
  );
}

export function coachingPeriod(r: Pick<CoachReview, "coachingFrom" | "coachingUntil">, t: TranslateFn, locale: Locale) {
  if (!r.coachingFrom) return null;
  const from = formatDate(r.coachingFrom, locale);
  return r.coachingUntil ? t("marketplace.reviews.coachingRange", { from, to: formatDate(r.coachingUntil, locale) }) : t("marketplace.reviews.coachingSince", { date: from });
}

/** Eine veröffentlichte Bewertung mit Prüf-Hinweis und ggf. Antwort des Coaches. */
export function ReviewItem({ review, coachName, t, locale, children }: { review: CoachReview; coachName: string; t: TranslateFn; locale: Locale; children?: ReactNode }) {
  const period = coachingPeriod(review, t, locale);
  return (
    <article className="space-y-2 border-t border-line pt-3 first:border-t-0 first:pt-0" data-testid="review">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Stars value={review.rating} t={t} />
        {review.publishedAt && <span className="text-xs text-fg-3">{formatDate(review.publishedAt, locale)}</span>}
      </div>
      {review.body && <p className="whitespace-pre-line text-sm text-fg-2">{review.body}</p>}
      <p className="text-xs text-fg-3">
        {review.displayName ?? t("marketplace.reviews.anonymous")} · <span className="text-gold">{t("marketplace.reviews.verified")}</span>
        {period && <> · {period}</>}
      </p>
      {review.reply && (
        <div className="ml-3 border-l-2 border-gold/50 pl-3">
          <p className="text-xs font-medium text-fg-2">{t("marketplace.reviews.replyBy", { coach: coachName })}</p>
          <p className="whitespace-pre-line text-sm text-fg-2">{review.reply}</p>
        </div>
      )}
      {children}
    </article>
  );
}

/** Pflichtinformation nach § 5b Abs. 3 UWG: ob und wie sichergestellt wird, dass Bewertungen echt sind. Direkt bei den Bewertungen. */
export function ReviewPolicy({ t, open = false }: { t: TranslateFn; open?: boolean }) {
  return (
    <details className="rounded-lg border border-line p-3 text-sm" open={open} data-testid="review-policy">
      <summary className="cursor-pointer font-medium">{t("marketplace.reviews.policy.title")}</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-fg-2">
        <li>{t("marketplace.reviews.policy.verified")}</li>
        <li>{t("marketplace.reviews.policy.moderation")}</li>
        <li>{t("marketplace.reviews.policy.negative")}</li>
        <li>{t("marketplace.reviews.policy.coach")}</li>
        <li>{t("marketplace.reviews.policy.order")}</li>
      </ul>
    </details>
  );
}
