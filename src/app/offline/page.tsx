import { WifiOff } from "lucide-react";
import { getT } from "@/i18n/server";
import { Logo } from "@/components/brand/logo";
import { RetryButton } from "@/components/pwa/retry-button";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("offline", { robots: { index: false, follow: false } });

/** Wird vom Service Worker zwischengespeichert und ohne Verbindung angezeigt (keine nutzerbezogenen Inhalte). */
export default async function OfflinePage() {
  const { t } = await getT();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <Logo compact />
      <WifiOff className="size-10 text-gold" aria-hidden />
      <h1 className="text-2xl font-semibold">{t("pwa.offlineTitle")}</h1>
      <p className="text-fg-2">{t("pwa.offlineText")}</p>
      <RetryButton label={t("pwa.retry")} />
    </main>
  );
}
