"use client";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";

export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useT();
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 text-center" role="alert">
      <p className="text-lg font-semibold">{t("errors.generic")}</p>
      <Button onClick={reset} variant="secondary">{t("errors.tryAgain")}</Button>
    </div>
  );
}
