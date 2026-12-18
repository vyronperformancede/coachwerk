"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Loader2, RefreshCw } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { pollDeviceLoginAction, startDeviceLoginAction } from "@/server/account-extra-actions";

type Phase = "loading" | "waiting" | "signing" | "expired" | "denied" | "error";

const LIFETIME_MS = 3 * 60_000;

/** Neues Gerät: QR-Code + Code anzeigen und auf die Bestätigung am angemeldeten Gerät warten. */
export function QrLogin({ next }: { next: string }) {
  const { t } = useT();
  const [phase, setPhase] = useState<Phase>("loading");
  const [code, setCode] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(0);

  const start = useCallback(async () => {
    setPhase("loading");
    setError(null);
    const r = await startDeviceLoginAction();
    if (!r.ok) { setError(r.error); setPhase("error"); return; }
    setCode(r.code);
    started.current = Date.now();
    setQr(await QRCode.toDataURL(`${window.location.origin}/verbinden?c=${r.code}`, { margin: 1, width: 240, color: { dark: "#080808", light: "#ffffff" } }));
    setPhase("waiting");
  }, []);

  useEffect(() => { void Promise.resolve().then(start); }, [start]);

  useEffect(() => {
    if (phase !== "waiting") return;
    const timer = window.setInterval(async () => {
      if (Date.now() - started.current > LIFETIME_MS) { setPhase("expired"); return; }
      const r = await pollDeviceLoginAction();
      if (r.state === "pending") return;
      if (r.state === "approved") {
        setPhase("signing");
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- volle Navigation zum Route-Handler (prüft Sperre/2FA)
        window.location.href = `/auth/passkey?next=${encodeURIComponent(next)}`;
      } else if (r.state === "denied") setPhase("denied");
      else if (r.state === "failed") { setError("accountExtra.device.failed"); setPhase("error"); }
      else setPhase("expired");
    }, 2000);
    return () => window.clearInterval(timer);
  }, [phase, next]);

  return (
    <div className="space-y-4 text-center" data-testid="qr-login">
      <p className="text-sm text-fg-2">{t("accountExtra.device.loginText")}</p>
      {phase === "waiting" && qr && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- Data-URL aus dem Browser */}
          <img src={qr} alt="" width={240} height={240} className="mx-auto rounded-lg bg-white p-2" />
          <div>
            <p className="text-xs text-fg-3">{t("accountExtra.device.loginCode")}</p>
            <p className="font-mono text-2xl font-semibold tracking-[0.3em] text-gold" data-testid="qr-login-code">{code.slice(0, 4)}-{code.slice(4)}</p>
          </div>
          <p className="flex items-center justify-center gap-2 text-sm text-fg-2"><Loader2 className="size-4 animate-spin" aria-hidden />{t("accountExtra.device.waiting")}</p>
        </>
      )}
      {phase === "loading" && <Loader2 className="mx-auto size-6 animate-spin text-fg-3" aria-hidden />}
      {phase === "signing" && <p role="status" className="text-sm text-success">{t("accountExtra.device.signingIn")}</p>}
      {(phase === "expired" || phase === "denied" || phase === "error") && (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-warning">
            {t((phase === "expired" ? "accountExtra.device.expired" : phase === "denied" ? "accountExtra.device.denied" : error ?? "errors.generic") as MessageKey)}
          </p>
          <Button variant="secondary" onClick={() => void start()}><RefreshCw className="size-4" aria-hidden />{t("accountExtra.device.newCode")}</Button>
        </div>
      )}
      <p className="text-xs text-fg-3">{t("accountExtra.device.mfaHint")}</p>
    </div>
  );
}
