import Link from "next/link";
import { getT } from "@/i18n/server";
import { Logo } from "@/components/brand/logo";

/** Schlanker Rahmen für öffentliche Bewerbungsseiten von Coaches (ohne Marketing-Navigation). */
export default async function ApplicationLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <div className="flex min-h-dvh flex-col">
      <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">{children}</main>
      <footer className="border-t border-line py-6 text-center text-xs text-fg-3">
        <div className="mb-2 flex justify-center"><Logo compact /></div>
        <p>{t("leads.public.poweredBy")}</p>
        <p className="mt-2 space-x-4">
          <Link href="/impressum" className="hover:text-fg">{t("marketing.footer.imprint")}</Link>
          <Link href="/datenschutz" className="hover:text-fg">{t("marketing.footer.privacy")}</Link>
        </p>
      </footer>
    </div>
  );
}
