import { getT } from "@/i18n/server";
import { requireUser } from "@/server/auth";
import { ResetForm } from "./reset-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newPassword", { robots: { index: false } });

export default async function ResetPage() {
  await requireUser(); // Recovery-Link erzeugt eine temporäre Sitzung
  const { t } = await getT();
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold">{t("auth.reset.title")}</h1>
      <ResetForm />
    </>
  );
}
