"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Check } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { inviteClientAction } from "../actions";

export function InvitePanel({ clientId, hasEmail, linked, openUntil }: { clientId: string; hasEmail: boolean; linked: boolean; openUntil: string | null }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(inviteClientAction, initialState);
  const keep = useKeepForm(action, state);
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const link = state.ok ? state.data?.link : undefined;
  useEffect(() => {
    if (!link) return;
    let alive = true;
    // QR-Code wird lokal im Browser erzeugt; der Link verlässt das Gerät nicht
    QRCode.toDataURL(link, { margin: 1, width: 220, color: { dark: "#080808", light: "#ffffff" } }).then((d) => { if (alive) setQr(d); }, () => setQr(null));
    return () => { alive = false; };
  }, [link]);
  if (linked) return <p className="text-sm text-fg-2">{t("clients.linked")}</p>;
  if (!hasEmail) return <p className="text-sm text-fg-2">{t("clients.noEmail")}</p>;
  return (
    <div className="space-y-3">
      <FormError error={state.error} />
      {state.ok && state.data?.link ? (
        <>
          <Alert tone="success">{t("clients.inviteSent")}</Alert>
          <label className="block text-sm font-medium" htmlFor="invite-link">{t("clients.inviteLink")}</label>
          <div className="flex gap-2">
            <Input id="invite-link" readOnly value={state.data.link} onFocus={(e) => e.currentTarget.select()} />
            <Button variant="secondary" aria-label={t("clients.inviteCopy")} onClick={async () => { await navigator.clipboard.writeText(state.data!.link); setCopied(true); }}>
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            </Button>
          </div>
          {qr && (
            <figure className="space-y-1">
              {/* eslint-disable-next-line @next/next/no-img-element -- lokal erzeugte data:-URL */}
              <img src={qr} width={220} height={220} alt={t("clients.inviteQrAlt")} className="rounded-lg" />
              <figcaption className="text-xs text-fg-3">{t("clients.inviteQrHint")}</figcaption>
            </figure>
          )}
          <p className="text-xs text-fg-3">{state.data.emailedTo ? t("clients.inviteEmailed", { email: state.data.emailedTo }) : t("clients.inviteEmailNotice")}</p>
        </>
      ) : (
        <form {...keep} className="space-y-2">
          <input type="hidden" name="clientId" value={clientId} />
          {openUntil && <p className="text-xs text-fg-3">{t("team.expires")}: {openUntil}</p>}
          <Button type="submit" className="w-full" loading={pending}>{t("clients.invite")}</Button>
        </form>
      )}
    </div>
  );
}
