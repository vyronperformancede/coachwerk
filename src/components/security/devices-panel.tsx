import { Laptop, Smartphone, Tablet, AppWindow } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { isDemoSession } from "@/server/demo";
import { loadMyDevices } from "@/server/s4";
import { deviceText } from "@/lib/security/device-text";
import { Badge } from "@/components/ui/feedback";
import { RevokeDeviceButton, RevokeOthersButton } from "./devices-buttons";

const ICONS = { desktop: Laptop, mobile: Smartphone, tablet: Tablet, app: AppWindow } as const;

/** Angemeldete Geräte mit Abmelden je Gerät und „Alle anderen abmelden“ (Einstellungen von Coach, Kunde, Selbst-Tracker). */
export async function DevicesPanel() {
  const [{ t, locale }, devices, demo] = await Promise.all([getT(), loadMyDevices(), isDemoSession()]);
  const others = devices.filter((d) => !d.current).length;
  return (
    <div className="space-y-3" data-testid="devices-panel">
      <ul className="divide-y divide-line rounded-lg border border-line">
        {devices.map((d) => {
          const Icon = ICONS[d.kind as keyof typeof ICONS] ?? Laptop;
          return (
            <li key={d.sessionId} className="flex flex-wrap items-center gap-3 p-3">
              <Icon className="size-5 shrink-0 text-gold" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <span className="break-words">{deviceText(t, d)}</span>
                  {d.current && <Badge tone="gold">{t("sAll.devices.current")}</Badge>}
                </p>
                <p className="text-xs text-fg-3">
                  {t("sAll.devices.firstSeen", { date: formatDateTime(d.firstSeen, locale) })} · {t("sAll.devices.lastSeen", { date: formatDateTime(d.lastSeen, locale) })}
                </p>
              </div>
              {!d.current && !demo && <RevokeDeviceButton sessionId={d.sessionId} />}
            </li>
          );
        })}
        {!devices.length && <li className="p-3 text-sm text-fg-3">{t("sAll.devices.empty")}</li>}
      </ul>
      {others > 0 && !demo && <RevokeOthersButton />}
      <p className="text-xs text-fg-3">{t("sAll.devices.privacy")}</p>
    </div>
  );
}
