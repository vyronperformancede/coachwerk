import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Passwort vergessen", robots: { index: false } };

export default async function ForgotPage() {
  const { t } = await getT();
  return (
    <>
      <h1 className="text-xl font-semibold">{t("auth.forgot.title")}</h1>
      <p className="mb-6 mt-1 text-sm text-fg-2">{t("auth.forgot.subtitle")}</p>
      <ForgotForm />
    </>
  );
}
