import { redirect } from "next/navigation";
import { Smartphone } from "lucide-react";
import { getT } from "@/i18n/server";
import { intlTag } from "@/i18n/config";
import { pageMetadata } from "@/lib/page-meta";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/server/auth";
import { Alert } from "@/components/ui/feedback";
import { DeviceConfirm } from "@/components/account-extra/device-confirm";

export const dynamic = "force-dynamic";
export const generateMetadata = () => pageMetadata("deviceConnect", { robots: { index: false } });

/** Ziel des QR-Codes: angemeldetes Gerät bestätigt die Anmeldung eines neuen Geräts. */
export default async function ConnectDevicePage({ searchParams }: PageProps<"/verbinden">) {
  const sp = await searchParams;
  const code = typeof sp.c === "string" ? sp.c.toUpperCase().replace(/[^A-Z2-9]/g, "") : "";
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/verbinden?c=${code}`)}`);
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data } = code.length === 8 ? await supabase.rpc("device_login_peek", { p_code: code }) : { data: null };
  const req = data as { agent: string; createdAt: string; state: string } | null;
  const time = req ? new Intl.DateTimeFormat(intlTag(locale), { timeStyle: "short" }).format(new Date(req.createdAt)) : "";
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">{t("accountExtra.device.confirmTitle")}</h1>
      {!req || req.state !== "pending" ? (
        <Alert tone="warning">{t("accountExtra.device.invalid")}</Alert>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-fg-2">{t("accountExtra.device.confirmText")}</p>
          <div className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 p-3">
            <Smartphone className="size-6 shrink-0 text-gold" aria-hidden />
            <div>
              <p className="font-medium text-fg" data-testid="device-agent">{req.agent || t("accountExtra.device.unknownDevice")}</p>
              <p className="text-xs text-fg-3">{t("accountExtra.device.requested", { time })} · <span className="font-mono">{code.slice(0, 4)}-{code.slice(4)}</span></p>
            </div>
          </div>
          <Alert tone="warning">{t("accountExtra.device.warning")}</Alert>
          <DeviceConfirm code={code} />
        </div>
      )}
    </>
  );
}
