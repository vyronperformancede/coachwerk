"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { NATIVE_PUSH_TOKEN_KEY, nativePush, obtainNativePushToken } from "@/lib/native/push";
import { registerNativePushAction, removeNativePushAction } from "@/server/notification-actions";

type State = "loading" | "unsupported" | "denied" | "off" | "on";

/** Push-Mitteilungen in der iOS-App (APNs) – ersetzt dort den Web-Push-Schalter. */
export function NativePushToggle() {
  const { t } = useT();
  const [state, setState] = useState<State>("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const p = nativePush();
    void (p ? p.checkPermissions() : Promise.reject(new Error("unsupported"))).then((r) => {
      if (r.receive === "denied") setState("denied");
      else setState(r.receive === "granted" && localStorage.getItem(NATIVE_PUSH_TOKEN_KEY) ? "on" : "off");
    }).catch(() => setState("unsupported"));
  }, []);

  if (state === "loading") return null;
  if (state === "unsupported") return <p className="text-sm text-fg-3">{t("push.unsupported")}</p>;
  if (state === "denied") return <p className="text-sm text-fg-3">{t("push.nativeDenied")}</p>;

  const enable = async () => {
    const p = nativePush();
    if (!p) return;
    setBusy(true); setError(null);
    try {
      if ((await p.requestPermissions()).receive !== "granted") { setState("denied"); return; }
      const token = await obtainNativePushToken(p);
      const res = await registerNativePushAction(token, "iPhone-App");
      if (res.error) { setError(res.error); return; }
      localStorage.setItem(NATIVE_PUSH_TOKEN_KEY, token);
      setState("on");
    } catch { setError("push.error"); } finally { setBusy(false); }
  };
  const disable = async () => {
    setBusy(true); setError(null);
    try {
      const token = localStorage.getItem(NATIVE_PUSH_TOKEN_KEY);
      if (token) await removeNativePushAction(token);
      localStorage.removeItem(NATIVE_PUSH_TOKEN_KEY);
      setState("off");
    } catch { setError("push.error"); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2">
      {error && <Alert tone="danger">{t(error as MessageKey)}</Alert>}
      {state === "on" && <p className="text-sm text-success">{t("push.enabled")}</p>}
      <Button type="button" size="sm" variant={state === "on" ? "secondary" : "primary"} disabled={busy} onClick={state === "on" ? disable : enable}>
        {state === "on" ? t("push.disable") : t("push.enable")}
      </Button>
    </div>
  );
}
