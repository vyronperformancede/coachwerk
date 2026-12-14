import type { ReactNode } from "react";
import { getT } from "@/i18n/server";
import { isDemoSession } from "@/server/demo";
import { Alert } from "@/components/ui/feedback";

/** Blendet Kontoeinstellungen (Passwort, 2FA, Löschung) im Demo-Zugang aus und zeigt stattdessen einen Hinweis. */
export async function NotInDemo({ children }: { children: ReactNode }) {
  if (!(await isDemoSession())) return <>{children}</>;
  const { t } = await getT();
  return <Alert>{t("demo.securityHint")}</Alert>;
}
