import { NotInDemo } from "@/components/demo/not-in-demo";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { getActiveMembership, requireUser } from "@/server/auth";
import { Logo } from "@/components/brand/logo";
import { Alert } from "@/components/ui/feedback";
import { MfaPanel } from "@/app/app/einstellungen/forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("security", { robots: { index: false } });

/** Zwei-Faktor-Einrichtung unabhängig von einer Organisation (z. B. für Plattform-Admins ohne Arbeitsbereich). */
export default async function SecurityPage({ searchParams }: PageProps<"/sicherheit">) {
  await requireUser();
  const sp = await searchParams;
  const { t } = await getT();
  const hasOrg = !!(await getActiveMembership("staff"));
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-4 py-10">
      <Logo />
      {sp.mfa === "admin" && <Alert tone="warning">{t("admin.mfaRequired")}</Alert>}
      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">
        <h1 className="mb-4 text-xl font-semibold">{t("auth.mfa.title")}</h1>
        <NotInDemo><MfaPanel /></NotInDemo>
      </div>
      <p className="text-sm">
        <Link href={sp.mfa === "admin" ? "/admin" : hasOrg ? "/app" : "/onboarding"} className="text-gold underline">
          {t("common.next")}
        </Link>
      </p>
    </main>
  );
}
