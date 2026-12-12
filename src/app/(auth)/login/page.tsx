import Link from "next/link";
import { getT } from "@/i18n/server";
import { LoginForm } from "./login-form";
import { Alert } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("login", { robots: { index: false } });

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { t } = await getT();
  const sp = await searchParams;
  const next = sp.next;
  return (
    <>
      <h1 className="text-xl font-semibold">{t("auth.login.title")}</h1>
      <p className="mb-6 mt-1 text-sm text-fg-2">{t("auth.login.subtitle")}</p>
      {sp.gesperrt && <Alert tone="danger" className="mb-4">{t("errors.accountLocked")}</Alert>}
      <LoginForm next={typeof next === "string" ? next : undefined} />
      <p className="mt-6 text-center text-sm text-fg-2">
        {t("auth.login.noAccount")}{" "}
        <Link href="/registrieren" className="text-gold underline underline-offset-2 hover:text-gold-light">{t("auth.login.register")}</Link>
      </p>
    </>
  );
}
