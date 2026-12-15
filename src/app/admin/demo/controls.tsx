"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { initialState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { FormError } from "@/components/ui/form-message";
import { CopyLink } from "@/components/billing/promo-code";
import { createDemoLinkAction, createShortDemoLinkAction, revokeDemoLinkAction } from "./actions";

/** Link erzeugen/ersetzen und sperren; der neue Link wird nur direkt nach dem Erzeugen angezeigt. */
export function DemoLinkControls({ role, active, short, hasAccount }: { role: string; active: boolean; short: boolean; hasAccount: boolean }) {
  const { t } = useT();
  const [created, create, creating] = useActionState(createDemoLinkAction, initialState);
  const [revoked, revoke, revoking] = useActionState(revokeDemoLinkAction, initialState);
  const [shortened, shorten, shortening] = useActionState(createShortDemoLinkAction, initialState);
  const link = created.ok ? created.data?.link : undefined;
  return (
    <div className="space-y-3">
      <FormError error={created.error ?? revoked.error ?? shortened.error} />
      {link && (
        <Alert tone="success">
          <p>{t("demo.admin.created")}</p>
          <p className="mt-2 break-all font-mono text-xs">{link}</p>
          <div className="mt-2"><CopyLink link={link} label={t("demo.admin.copy")} /></div>
        </Alert>
      )}
      {revoked.ok && !link && <Alert tone="success">{t("demo.admin.revoked")}</Alert>}
      <div className="flex flex-wrap gap-2">
        <form action={create}>
          <input type="hidden" name="role" value={role} />
          <Button type="submit" disabled={!hasAccount} loading={creating}>{t(active && !short ? "demo.admin.rotate" : "demo.admin.create")}</Button>
        </form>
        {!short && (
          <form action={shorten}>
            <input type="hidden" name="role" value={role} />
            <Button type="submit" variant="secondary" disabled={!hasAccount} loading={shortening}>{t("demo.admin.enableShort")}</Button>
          </form>
        )}
        {active && (
          <form action={revoke}>
            <input type="hidden" name="role" value={role} />
            <Button type="submit" variant="secondary" loading={revoking}>{t("demo.admin.revoke")}</Button>
          </form>
        )}
      </div>
    </div>
  );
}
