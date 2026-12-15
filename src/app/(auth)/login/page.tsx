import Link from "next/link";
import { getT } from "@/i18n/server";
import { LoginForm } from "./login-form";
import { Alert } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { AuthDivider, OAuthButtons } from "@/components/auth/oauth-buttons";
import { PasskeyLoginButton } from "@/components/auth/passkey";
import { parseProviders } from "@/lib/oauth";
import { createClient } from "@/lib/supabase/server";

export const generateMetadata = () => pageMetadata("login", { robots: { index: false } });

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { t } = await getT();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const supabase = await createClient();
  const [{ data: rawProviders }, { data: passkey }] = await Promise.all([supabase.rpc("oauth_providers_enabled"), supabase.rpc("passkey_login_enabled")]);
  const providers = parseProviders(rawProviders);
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
      <p className="mb-6 mt-1 text-sm text-fg-2">{t("auth.login.subtitle")}</p>
      {sp.gesperrt && <Alert tone="danger" className="mb-4">{t("errors.accountLocked")}</Alert>}
      {errorKey && <Alert tone="warning" className="mb-4">{t(errorKey)}</Alert>}
      {passkey === true && <PasskeyLoginButton next={next} />}
      <OAuthButtons providers={providers} next={next} className={passkey === true ? "mt-3" : ""} />
      {passkey === true && providers.length === 0 && <AuthDivider />}
      <LoginForm next={next} passkeyAutofill={passkey === true} />
      <p className="mt-6 text-center text-sm text-fg-2">
        {t("auth.login.noAccount")}{" "}
        <Link href="/registrieren" className="text-gold underline underline-offset-2 hover:text-gold-light">{t("auth.login.register")}</Link>
      </p>
    </>
  );
}
