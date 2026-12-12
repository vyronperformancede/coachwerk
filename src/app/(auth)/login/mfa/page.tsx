import { getT } from "@/i18n/server";
import { MfaForm } from "./mfa-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("twoFactor", { robots: { index: false } });

export default async function MfaPage({ searchParams }: PageProps<"/login/mfa">) {
  const { t } = await getT();
  const next = (await searchParams).next;
  return (
    <>
      <h1 className="text-xl font-semibold">{t("auth.mfa.challengeTitle")}</h1>
      <p className="mb-6 mt-1 text-sm text-fg-2">{t("auth.mfa.challengeText")}</p>
      <MfaForm next={typeof next === "string" ? next : undefined} />
    </>
  );
}
