import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";
import { getT } from "@/i18n/server";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Registrieren", description: `Erstelle dein Konto bei ${brand.productName}.` };

export default async function RegisterPage({ searchParams }: PageProps<"/registrieren">) {
  const { t } = await getT();
  const next = (await searchParams).next;
  return (
    <>
      <h1 className="text-xl font-semibold">{t("auth.register.title")}</h1>
      <p className="mb-6 mt-1 text-sm text-fg-2">{t("auth.register.subtitle")}</p>
      <RegisterForm next={typeof next === "string" ? next : undefined} />
      <p className="mt-6 text-center text-sm text-fg-2">
        {t("auth.register.haveAccount")}{" "}
        <Link href="/login" className="text-gold underline underline-offset-2 hover:text-gold-light">{t("auth.login.submit")}</Link>
      </p>
    </>
  );
}
