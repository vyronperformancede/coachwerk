import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { getActiveMembership, requireUser } from "@/server/auth";
import { Logo } from "@/components/brand/logo";
import { OrgForm } from "./org-form";

export const metadata: Metadata = { title: "Einrichtung", robots: { index: false } };

export default async function OnboardingPage() {
  await requireUser();
  if (await getActiveMembership("staff")) redirect("/app");
  const { t } = await getT();
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-10">
      <Logo className="mb-8" />
      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">
        <h1 className="text-xl font-semibold">{t("onboarding.title")}</h1>
        <p className="mb-6 mt-1 text-sm text-fg-2">{t("onboarding.subtitle")}</p>
        <OrgForm />
      </div>
    </main>
  );
}
