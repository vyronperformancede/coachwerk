"use client";

import { useEffect, useState, useTransition } from "react";
import QRCode from "qrcode";
import { QrCode, RefreshCw } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { createCheckinCodeAction } from "./actions";

/** Persönlicher Check-in-Code: zufälliges Einmal-Token, 120 Sekunden gültig, ohne personenbezogene Daten. */
export function CheckinCode() {
  const { t } = useT();
  const [qr, setQr] = useState<{ src: string; expires: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const [pending, start] = useTransition();

  const create = () => start(async () => {
    const r = await createCheckinCodeAction();
    if (!r.ok) { setError(r.error); setQr(null); return; }
    setError(null);
    const src = await QRCode.toDataURL(r.payload, { margin: 2, width: 260, errorCorrectionLevel: "M", color: { dark: "#080808", light: "#ffffff" } });
    setQr({ src, expires: new Date(r.expiresAt).getTime() });
  });

  useEffect(() => {
    if (!qr) return;
    const tick = () => setLeft(Math.max(0, Math.round((qr.expires - new Date().getTime()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [qr]);

  return (
    <div className="space-y-3">
      {qr && left > 0 ? (
        <div className="flex flex-col items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- lokal erzeugtes Data-URL-Bild */}
          <img src={qr.src} alt={t("studio.qrAlt")} width={260} height={260} className="rounded-xl" data-testid="checkin-qr" />
          <p className="text-sm text-fg-2" role="timer">{t("studio.validFor", { s: left })}</p>
        </div>
      ) : qr ? <p className="text-sm text-fg-3">{t("studio.codeExpired")}</p> : null}
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
      <Button type="button" onClick={create} loading={pending} variant={qr ? "secondary" : "primary"}>
        {qr ? <RefreshCw className="size-4" aria-hidden /> : <QrCode className="size-4" aria-hidden />}{qr ? t("studio.newCode") : t("studio.showCode")}
      </Button>
      <p className="text-xs text-fg-3">{t("studio.codePrivacy")}</p>
    </div>
  );
}
