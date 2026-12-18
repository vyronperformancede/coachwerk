"use client";
import { useState, useTransition } from "react";
import { Send } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { sendNewsletterTestAction } from "@/server/account-extra-actions";

export function NewsletterTestButton() {
  const { t } = useT();
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="secondary" loading={busy} onClick={() => start(async () => {
        const r = await sendNewsletterTestAction();
        setMsg(r.ok ? "accountExtra.newsletter.admin.testSent" : r.error);
      })}><Send className="size-4" aria-hidden />{t("accountExtra.newsletter.admin.sendTest")}</Button>
      {msg && <p role="status" className="text-xs text-fg-3">{t(msg as MessageKey)}</p>}
    </div>
  );
}
