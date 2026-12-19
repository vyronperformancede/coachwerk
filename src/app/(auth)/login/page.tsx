import Link from "next/link";
import { QrCode } from "lucide-react";
import { getT } from "@/i18n/server";
import { LoginForm } from "./login-form";
import { Alert } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { AuthDivider, OAuthButtons } from "@/components/auth/oauth-buttons";
import { PasskeyLoginButton } from "@/components/auth/passkey";
import { parseProviders } from "@/lib/oauth";
import { isNativeAppRequest } from "@/server/native-app";
import { createClient } from "@/lib/supabase/server";
import { loadHostBranding } from "@/server/app-branding";
import { brand } from "@/config/brand";

export const generateMetadata = () => pageMetadata("login", { robots: { index: false } });

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { t } = await getT();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const supabase = await createClient();
  const [{ data: rawProviders }, { data: passkeyRaw }] = await Promise.all([supabase.rpc("oauth_providers_enabled"), supabase.rpc("passkey_login_enabled")]);
  // Coach-Domain: Passkeys (an a-i-1.de gebunden), Google/Apple (Rückleitung nur zur Plattform) und Registrierung entfallen
  const hostBrand = await loadHostBranding();
  // Google sperrt die Anmeldung in eingebetteten WebViews (iOS-App) – dort nur Apple/E-Mail/Passkey
  const native = await isNativeAppRequest();
  const providers = hostBrand ? [] : parseProviders(rawProviders).filter((p) => !(native && p === "google"));
  const passkey = hostBrand ? null : passkeyRaw;
  const errorKey =
    sp.error === "oauth" ? "auth.social.error"
    : sp.error === "link" ? "auth.social.linkError"
    : sp.error === "rate" ? "errors.rateLimited"
    : sp.error === "passkey" ? "auth.passkey.loginFailed"
    : sp.error === "demo" ? "demo.linkInvalid"
    : null;
  return (
    <>
      <h1 className="text-xl font-semibold">{t("auth.login.title")}</h1>
      <p className="mb-6 mt-1 text-sm text-fg-2">{hostBrand ? t("auth.login.subtitle").replaceAll(brand.productName, hostBrand.appName) : t("auth.login.subtitle")}</p>
      {sp.gesperrt && <Alert tone="danger" className="mb-4">{t("errors.accountLocked")}</Alert>}
      {errorKey && <Alert tone="warning" className="mb-4">{t(errorKey)}</Alert>}
      {sp.bestaetigt && !errorKey && <Alert tone="success" className="mb-4">{t("auth.login.emailConfirmed")}</Alert>}
      {sp.konto === "geloescht" && !errorKey && <Alert tone="success" className="mb-4">{t("settings.deleteNow.deleted")}</Alert>}
      {passkey === true && <PasskeyLoginButton next={next} />}
      <OAuthButtons providers={providers} next={next} className={passkey === true ? "mt-3" : ""} />
      {passkey === true && providers.length === 0 && <AuthDivider />}
      <LoginForm next={next} passkeyAutofill={passkey === true} />
      <Link href={next ? `/login/qr?next=${encodeURIComponent(next)}` : "/login/qr"} data-testid="qr-login-link"
        className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line text-sm text-fg-2 hover:border-gold hover:text-fg">
        <QrCode className="size-4 text-gold" aria-hidden />{t("accountExtra.device.loginButton")}
      </Link>
      {!hostBrand && (
        <p className="mt-6 text-center text-sm text-fg-2">
          {t("auth.login.noAccount")}{" "}
          <Link href="/registrieren" className="text-gold underline underline-offset-2 hover:text-gold-light">{t("auth.login.register")}</Link>
        </p>
      )}
    </>
  );
}
