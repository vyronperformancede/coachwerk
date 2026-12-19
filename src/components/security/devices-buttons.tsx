"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { revokeDeviceAction, revokeOtherDevicesAction } from "@/server/s4-actions";

export function RevokeDeviceButton({ sessionId }: { sessionId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  if (msg) return <p className="text-xs text-fg-2" role="status">{msg}</p>;
  return (
    <ConfirmButton variant="secondary" label={t("sAll.devices.signOut")} question={t("sAll.devices.signOutQuestion")}
      onConfirm={async () => {
        const r = await revokeDeviceAction(sessionId);
        setMsg(r.ok ? t("sAll.devices.signedOut") : t(r.error as MessageKey));
        router.refresh();
      }} />
  );
}

export function RevokeOthersButton() {
  const { t } = useT();
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  if (msg) return <p className="text-sm text-success" role="status">{msg}</p>;
  return (
    <ConfirmButton variant="danger" size="sm" label={t("sAll.devices.signOutOthers")} question={t("sAll.devices.signOutOthersQuestion")}
      onConfirm={async () => {
        const r = await revokeOtherDevicesAction();
        setMsg(r.ok ? t("sAll.devices.signedOutOthers", { count: r.count ?? 0 }) : t(r.error as MessageKey));
        router.refresh();
      }} />
  );
}
