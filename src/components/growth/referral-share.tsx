"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { Check, Copy, Mail, MessageCircle, Share2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { brand } from "@/config/brand";
import { Button, buttonClasses } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

const noop = () => () => {};

/** Empfehlungslink mit Kopieren, Teilen (System-Dialog), WhatsApp, E-Mail und QR-Code (lokal erzeugt). */
export function ReferralShare({ link, shareText }: { link: string; shareText: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  // System-Teilen-Dialog nur, wenn der Browser ihn anbietet (serverseitig immer aus)
  const canShare = useSyncExternalStore(noop, () => typeof navigator.share === "function", () => false);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(link, { margin: 1, width: 200, color: { dark: "#080808", light: "#ffffff" } }).then((d) => { if (alive) setQr(d); }, () => setQr(null));
    return () => { alive = false; };
  }, [link]);
  const message = `${shareText} ${link}`;
  return (
    <div className="grid gap-5 sm:grid-cols-[1fr_auto]">
      <div className="space-y-3">
        <label className="block text-sm font-medium" htmlFor="referral-link">{t("growth.referral.yourLink")}</label>
        <div className="flex gap-2">
          <Input id="referral-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} data-testid="referral-link" />
          <Button variant="secondary" aria-label={t("growth.referral.copy")} onClick={async () => { await navigator.clipboard?.writeText(link).catch(() => undefined); setCopied(true); }}>
            {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          </Button>
        </div>
        {copied && <p className="text-xs text-success" role="status">{t("growth.referral.copied")}</p>}
        <div className="flex flex-wrap gap-2">
          {canShare && (
            <Button variant="secondary" size="sm" onClick={() => navigator.share({ text: shareText, url: link }).catch(() => undefined)}>
              <Share2 className="size-4" aria-hidden /> {t("growth.referral.share")}
            </Button>
          )}
          <a className={buttonClasses("secondary", "sm")} href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="size-4" aria-hidden /> WhatsApp
          </a>
          <a className={buttonClasses("secondary", "sm")} href={`mailto:?subject=${encodeURIComponent(t("growth.referral.mailSubject", { product: brand.productName }))}&body=${encodeURIComponent(message)}`}>
            <Mail className="size-4" aria-hidden /> {t("growth.referral.email")}
          </a>
        </div>
      </div>
      {qr && (
        <figure className="space-y-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- lokal erzeugte data:-URL */}
          <img src={qr} width={160} height={160} alt={t("growth.referral.qrAlt")} className="rounded-lg" />
          <figcaption className="text-xs text-fg-3">{t("growth.referral.qrHint")}</figcaption>
        </figure>
      )}
    </div>
  );
}
