"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { newsletterLinkAction } from "@/server/account-extra-actions";

/** Abmeldeseite: erst Klick bestätigt (Link-Vorschauen von Mailprogrammen melden niemanden ab). */
export function UnsubscribeForm({ token }: { token: string }) {
  const { t } = useT();
  const [busy, start] = useTransition();
  const [state, setState] = useState<"idle" | "out" | "in">("idle");
  const [error, setError] = useState<string | null>(null);
  const run = (undo: boolean) => start(async () => {
    const r = await newsletterLinkAction({ token, undo });
    if (r.ok) { setState(undo ? "in" : "out"); setError(null); } else setError(r.error);
  });
  return (
    <div className="space-y-4">
      {state === "idle" && <Button loading={busy} onClick={() => run(false)} data-testid="unsubscribe-confirm">{t("accountExtra.newsletter.page.confirm")}</Button>}
      {state === "out" && (
        <>
          <p role="status" className="text-sm text-success" data-testid="unsubscribe-done">{t("accountExtra.newsletter.page.done")}</p>
          <Button variant="secondary" loading={busy} onClick={() => run(true)}>{t("accountExtra.newsletter.page.undo")}</Button>
        </>
      )}
      {state === "in" && <p role="status" className="text-sm text-success">{t("accountExtra.newsletter.page.back")}</p>}
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
    </div>
  );
}
