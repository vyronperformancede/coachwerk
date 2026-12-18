"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { setNewsletterAction } from "@/server/account-extra-actions";

/** Schalter in den Einstellungen: Monats-Newsletter an/aus (speichert sofort). */
export function NewsletterToggle({ on }: { on: boolean }) {
  const { t } = useT();
  const [value, setValue] = useState(on);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className="space-y-1">
      <label className="flex items-center gap-3 text-sm text-fg">
        <input type="checkbox" className="size-4 accent-[var(--color-gold)]" checked={value} disabled={busy} data-testid="newsletter-toggle"
          onChange={(e) => {
            const next = e.target.checked;
            setValue(next);
            start(async () => {
              const r = await setNewsletterAction({ on: next });
              if (!r.ok) setValue(!next);
              setMsg(r.ok ? "accountExtra.newsletter.saved" : r.error);
            });
          }} />
        {t("accountExtra.newsletter.on")}
      </label>
      {msg && <p role="status" className="text-xs text-fg-3">{t(msg as MessageKey)}</p>}
    </div>
  );
}
