import { getT } from "@/i18n/server";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";

export default async function NotFound() {
  const { t } = await getT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <p className="text-5xl font-semibold text-gold">404</p>
      <p className="max-w-sm text-fg-2">{t("errors.notFound")}</p>
      <ButtonLink href="/" variant="secondary">{t("errors.goHome")}</ButtonLink>
    </main>
  );
}
