"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { registerPushSubscriptionAction, removePushSubscriptionAction } from "@/server/notification-actions";
import { isIos } from "./install-hint";
import { NativePushToggle } from "./native-push-toggle";
import { isNativeIos } from "@/lib/native/bridge";
import { NATIVE_PUSH_TOKEN_KEY } from "@/lib/native/push";
import { removeNativePushAction } from "@/server/notification-actions";

type State = "loading" | "native" | "unsupported" | "ios" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? "Android" : isIos() ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return [browser, os].filter(Boolean).join(" · ");
}

/** Push für dieses Gerät ein-/ausschalten. Ohne VAPID-Konfiguration nur Hinweis (keine Scheinfunktion). */
export function PushToggle({ publicKey }: { publicKey: string | null }) {
  const { t } = useT();
  const [state, setState] = useState<State>("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (isNativeIos()) return setState("native");
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      if (!supported) return setState(isIos() && !standalone ? "ios" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  if (state === "loading") return null;
  if (state === "native") return <NativePushToggle />;
  if (!publicKey) return <p className="text-sm text-fg-3">{t("push.notConfigured")}</p>;
  if (state === "unsupported") return <p className="text-sm text-fg-3">{t("push.unsupported")}</p>;
  if (state === "ios") return <p className="text-sm text-fg-3">{t("push.iosHint")}</p>;
  if (state === "denied") return <p className="text-sm text-fg-3">{t("push.denied")}</p>;

  const enable = async () => {
    setBusy(true); setError(null);
    try {
      if ((await Notification.requestPermission()) !== "granted") { setState("denied"); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
      const res = await registerPushSubscriptionAction(sub.toJSON(), deviceLabel());
      if (res.error) { await sub.unsubscribe(); setError(res.error); return; }
      setState("on");
    } catch { setError("push.error"); } finally { setBusy(false); }
  };
  const disable = async () => {
    setBusy(true); setError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await removePushSubscriptionAction(sub.endpoint); await sub.unsubscribe(); }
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

/** Vor dem Abmelden: Push-Abo dieses Geräts entfernen (der Browser-Speicher wird anschließend ohnehin geleert). */
export async function unsubscribePushBeforeLogout() {
  try {
    const native = isNativeIos() ? localStorage.getItem(NATIVE_PUSH_TOKEN_KEY) : null;
    if (native) {
      await Promise.race([removeNativePushAction(native), new Promise((r) => setTimeout(r, 2000))]);
      localStorage.removeItem(NATIVE_PUSH_TOKEN_KEY);
      return;
    }
    if (!("serviceWorker" in navigator)) return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub) return;
    await Promise.race([removePushSubscriptionAction(sub.endpoint), new Promise((r) => setTimeout(r, 2000))]);
    await sub.unsubscribe();
  } catch { /* Abmeldung trotzdem fortsetzen */ }
}
