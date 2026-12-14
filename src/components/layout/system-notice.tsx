import type { ReactNode } from "react";
import { Wrench } from "lucide-react";
import { getT } from "@/i18n/server";
import { isSuperAdmin } from "@/server/auth";
import { loadSystemNotice } from "@/server/system";
import { isDemoSession } from "@/server/demo";
import { Alert } from "@/components/ui/feedback";

/**
 * Zeigt Ankündigungen an und sperrt im Wartungsmodus App- und Kundenbereich (Plattform-Admins ausgenommen).
 */
export async function SystemNoticeGate({ children }: { children: ReactNode }) {
  const { t } = await getT();
  const notice = await loadSystemNotice();
  if (notice.maintenance.enabled && !(await isSuperAdmin())) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center" role="status">
        <Wrench className="mx-auto mb-4 size-10 text-gold" aria-hidden />
        <h1 className="text-2xl font-semibold">{t("system.maintenanceTitle")}</h1>
        <p className="mt-2 whitespace-pre-line text-fg-2">{notice.maintenance.message || t("system.maintenanceText")}</p>
      </div>
    );
  }
  const demo = await isDemoSession();
  return (
    <>
      {demo && <Alert tone="info" className="mb-4">{t("demo.banner")}</Alert>}
      {notice.maintenance.enabled && <Alert tone="warning" className="mb-4">{t("system.maintenanceAdmin")}</Alert>}
      {notice.announcement.enabled && notice.announcement.message && (
        <Alert tone={notice.announcement.tone} className="mb-4"><span className="whitespace-pre-line">{notice.announcement.message}</span></Alert>
      )}
      {children}
    </>
  );
}
