import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Anmelden", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { t } = await getT();
  const next = (await searchParams).next;
  return (
    <>
      <h1 className="text-xl font-semibold">{t("auth.login.title")}</h1>
      <p className="mb-6 mt-1 text-sm text-fg-2">{t("auth.login.subtitle")}</p>
      <LoginForm next={typeof next === "string" ? next : undefined} />
      <p className="mt-6 text-center text-sm text-fg-2">
        {t("auth.login.noAccount")}{" "}
        <Link href="/registrieren" className="text-gold hover:text-gold-light">{t("auth.login.register")}</Link>
      </p>
    </>
  );
}
