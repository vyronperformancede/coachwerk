"use client";
import { useActionState, useState } from "react";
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
  const [copied, setCopied] = useState(false);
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
            <Button variant="secondary" aria-label="Copy" onClick={async () => { await navigator.clipboard.writeText(state.data!.link); setCopied(true); }}>
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            </Button>
          </div>
          <p className="text-xs text-fg-3">{t("clients.inviteEmailNotice")}</p>
        </>
      ) : (
        <form action={action} className="space-y-2">
          <input type="hidden" name="clientId" value={clientId} />
          {openUntil && <p className="text-xs text-fg-3">{t("team.expires")}: {openUntil}</p>}
          <Button type="submit" className="w-full" loading={pending}>{t("clients.invite")}</Button>
        </form>
      )}
    </div>
  );
}
