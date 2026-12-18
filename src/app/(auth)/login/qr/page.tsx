import Link from "next/link";
import { getT } from "@/i18n/server";
import { pageMetadata } from "@/lib/page-meta";
import { safeNext } from "@/lib/request";
import { QrLogin } from "@/components/account-extra/qr-login";

export const generateMetadata = () => pageMetadata("qrLogin", { robots: { index: false } });

/** Neues Gerät: Anmeldung per QR-Code, bestätigt auf einem Gerät, das schon angemeldet ist. */
export default async function QrLoginPage({ searchParams }: PageProps<"/login/qr">) {
  const { t } = await getT();
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined, "/app");
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">{t("accountExtra.device.loginTitle")}</h1>
      <QrLogin next={next} />
      <p className="mt-6 text-center text-sm">
        <Link href={next === "/app" ? "/login" : `/login?next=${encodeURIComponent(next)}`} className="text-gold underline underline-offset-2 hover:text-gold-light">{t("accountExtra.device.backToLogin")}</Link>
      </p>
    </>
  );
}
