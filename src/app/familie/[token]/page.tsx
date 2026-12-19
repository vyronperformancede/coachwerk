import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, Flame, Scale, Activity } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber, kgToLb } from "@/i18n/format";
import { brand } from "@/config/brand";
import { Logo } from "@/components/brand/logo";
import { loadPublicProgress } from "@/server/s4";
import { pageMetadata } from "@/lib/page-meta";

export const dynamic = "force-dynamic";
export const generateMetadata = () => pageMetadata("familyProgress", { robots: { index: false, follow: false }, referrer: "no-referrer" });

/** Öffentliche Lese-Ansicht für Familie/Freunde: nur freigegebene Kennzahlen, keine Anmeldung nötig. */
export default async function FamilyProgressPage({ params }: PageProps<"/familie/[token]">) {
  const { token } = await params;
  const data = await loadPublicProgress(token);
  if (!data) notFound();
  const { t, locale } = await getT();
  const site = "/";
  if (data.state !== "ok") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-4 py-10">
        <Logo />
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6" data-testid="family-gone">
          <h1 className="text-xl font-semibold">{t("sAll.public.goneTitle")}</h1>
          <p className="mt-2 text-sm text-fg-2">{t("sAll.public.goneText")}</p>
        </div>
      </main>
    );
  }
  const imperial = data.unit === "imperial";
  const weight = data.weightChange == null ? null : imperial ? kgToLb(data.weightChange) : data.weightChange;
  const weeks = data.weeks ?? null;
  const max = Math.max(1, ...(weeks ?? []).map((w) => w.count));
  const tiles = [
    data.workouts != null && { icon: CalendarCheck, label: t("sAll.public.workouts"), value: formatNumber(data.workouts, locale) },
    data.streak != null && { icon: Flame, label: t("sAll.public.streak"), value: formatNumber(data.streak, locale) },
    weight != null && { icon: Scale, label: t("sAll.public.weight"), value: `${weight > 0 ? "+" : weight < 0 ? "−" : "±"}${formatNumber(Math.abs(weight), locale, 1)} ${imperial ? "lb" : "kg"}` },
    data.activities != null && { icon: Activity, label: t("sAll.public.activities"), value: formatNumber(data.activities, locale) },
  ].filter(Boolean) as { icon: typeof Flame; label: string; value: string }[];
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-8" data-testid="family-page">
      <Logo />
      <header>
        <h1 className="text-2xl font-semibold">{data.name ? t("sAll.public.titleNamed", { name: data.name }) : t("sAll.public.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("sAll.public.intro", { product: brand.productName })}</p>
      </header>
      <section className="grid grid-cols-2 gap-3">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
            <x.icon className="size-5 text-gold" aria-hidden />
            <p className="mt-2 text-2xl font-semibold tabular-nums">{x.value}</p>
            <p className="text-xs text-fg-3">{x.label}</p>
          </div>
        ))}
      </section>
      {weeks && (
        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <h2 className="text-sm font-semibold">{t("sAll.public.perWeek")}</h2>
          <div className="mt-4 flex h-32 items-end gap-1" role="img" aria-label={t("sAll.public.perWeek")}>
            {weeks.map((w) => (
              <div key={w.week} className="flex flex-1 flex-col items-center gap-1" title={`${t("sAll.public.weekOf", { date: formatDate(w.week, locale) })}: ${w.count}`}>
                <span className="text-[10px] tabular-nums text-fg-3">{w.count || ""}</span>
                <div className="w-full rounded-t bg-gold" style={{ height: `${Math.max(2, (w.count / max) * 100)}px`, opacity: w.count ? 1 : 0.25 }} />
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-fg-3">
            {data.lastWorkout ? t("sAll.public.lastWorkout", { date: formatDate(data.lastWorkout, locale) }) : t("sAll.public.noWorkout")}
          </p>
        </section>
      )}
      {!weeks && data.lastWorkout && <p className="text-sm text-fg-2">{t("sAll.public.lastWorkout", { date: formatDate(data.lastWorkout, locale) })}</p>}
      <footer className="space-y-2 border-t border-line pt-4 text-sm">
        {data.expiresAt && <p className="text-xs text-fg-3">{t("sAll.public.expiresAt", { date: formatDate(data.expiresAt, locale) })}</p>}
        <Link href={site} className="text-gold underline">{t("sAll.public.cta", { product: brand.productName })}</Link>
      </footer>
    </main>
  );
}
