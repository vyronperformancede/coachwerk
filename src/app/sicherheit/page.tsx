import { NotInDemo } from "@/components/demo/not-in-demo";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { getActiveMembership, isSuperAdmin, requireUser } from "@/server/auth";
import { Logo } from "@/components/brand/logo";
import { Alert } from "@/components/ui/feedback";
import { MfaPanel } from "@/app/app/einstellungen/forms";
import { pageMetadata } from "@/lib/page-meta";
import { PasskeyPanel } from "@/components/auth/passkey";
import { EmailChangePanel } from "@/components/account/email-change";
import { brand } from "@/config/brand";
import { DevicesPanel } from "@/components/security/devices-panel";
import { loadHostBranding } from "@/server/app-branding";
import { createClient } from "@/lib/supabase/server";

export const generateMetadata = () => pageMetadata("security", { robots: { index: false } });

/** Zwei-Faktor-Einrichtung unabhängig von einer Organisation (z. B. für Plattform-Admins ohne Arbeitsbereich). */
export default async function SecurityPage({ searchParams }: PageProps<"/sicherheit">) {
  const user = await requireUser();
  const sp = await searchParams;
  const { t } = await getT();
  const hasOrg = !!(await getActiveMembership("staff"));
  const passkeyEnabled = (await (await createClient()).rpc("passkey_login_enabled")).data === true && !(await loadHostBranding()); // Coach-Domain: Passkeys sind an a-i-1.de gebunden
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-4 py-10">
      <Logo />
      {sp.mfa === "admin" && <Alert tone="warning">{t("admin.mfaRequired")}</Alert>}
      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">
        <h1 className="mb-4 text-xl font-semibold">{t("auth.mfa.title")}</h1>
        <NotInDemo><MfaPanel /></NotInDemo>
      </div>
      <div id="email" className="rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">
        <h2 className="mb-2 text-xl font-semibold">{t("accountExtra.emailChange.title")}</h2>
        <p className="mb-4 text-sm text-fg-2">{t("accountExtra.emailChange.text", { product: brand.productName })}</p>
        <NotInDemo><EmailChangePanel current={user.email ?? ""} pending={user.new_email ?? null} from="/sicherheit" status={typeof sp.email === "string" ? sp.email : undefined} /></NotInDemo>
      </div>
      {passkeyEnabled && (
        <div id="passkeys" className="rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">
          <h2 className="mb-4 text-xl font-semibold">{t("auth.passkey.title")}</h2>
          <NotInDemo><PasskeyPanel /></NotInDemo>
        </div>
      )}
      <div id="geraete" className="rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">
        <h2 className="mb-2 text-xl font-semibold">{t("sAll.devices.title")}</h2>
        <p className="mb-4 text-sm text-fg-2">{t("sAll.devices.text")}</p>
        <DevicesPanel />
      </div>
      <p className="text-sm">
        <Link href={sp.mfa === "admin" || (!hasOrg && (await isSuperAdmin())) ? "/admin" : hasOrg ? "/app" : "/onboarding"} className="text-gold underline">
          {t("common.next")}
        </Link>
      </p>
    </main>
  );
}
