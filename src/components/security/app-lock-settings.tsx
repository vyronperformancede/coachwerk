"use client";
import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/client";
import { LOCK_ACTIVE_KEY, LOCK_AFTER, LOCK_KEY, LOCK_SEEN_KEY, parseLock, type LockAfter } from "@/lib/app-lock";
import { Field, Select } from "@/components/ui/form";

/** Einstellungen der App-Sperre für dieses Gerät (nur mit mindestens einem Passkey). */
export function AppLockSettings({ userId }: { userId: string }) {
  const { t } = useT();
  const [hasPasskey, setHasPasskey] = useState<boolean | null>(null);
  const [on, setOn] = useState(false);
  const [after, setAfter] = useState<LockAfter>(5);

  useEffect(() => {
    const s = parseLock(localStorage.getItem(LOCK_KEY), userId);
    /* eslint-disable react-hooks/set-state-in-effect -- einmaliges Laden aus localStorage nach dem Mounten */
    if (s) { setOn(true); setAfter(s.after); }
    /* eslint-enable react-hooks/set-state-in-effect */
    createClient().auth.passkey.list().then(({ data }) => setHasPasskey((data ?? []).length > 0)).catch(() => setHasPasskey(false));
  }, [userId]);

  const store = (nextOn: boolean, nextAfter: LockAfter) => {
    setOn(nextOn); setAfter(nextAfter);
    try {
      if (nextOn) {
        localStorage.setItem(LOCK_KEY, JSON.stringify({ on: true, after: nextAfter, user: userId }));
        localStorage.setItem(LOCK_SEEN_KEY, String(Date.now()));
      } else { localStorage.removeItem(LOCK_KEY); localStorage.removeItem(LOCK_ACTIVE_KEY); }
    } catch { /* privat/voll */ }
  };

  const disabled = !hasPasskey && !on;
  return (
    <div className="space-y-3" data-testid="app-lock-settings">
      <p className="text-sm text-fg-2">{t("everyday.lock.lead")}</p>
      {hasPasskey === false && !on && <p className="text-sm text-gold">{t("everyday.lock.needPasskey")}</p>}
      <label className="flex min-h-11 items-center gap-3">
        <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => store(!on, after)} data-testid="app-lock-toggle"
          className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors disabled:opacity-40 ${on ? "border-gold bg-gold" : "border-line bg-surface-2"}`}>
          <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-0.5"}`} />
        </button>
        <span className="text-sm">{t("everyday.lock.enabled")}</span>
      </label>
      {on && (
        <Field label={t("everyday.lock.after")}>
          {(f) => (
            <Select {...f} value={after} onChange={(e) => store(true, Number(e.target.value) as LockAfter)}>
              {LOCK_AFTER.map((m) => <option key={m} value={m}>{t(`everyday.lock.afterOption.${m}` as MessageKey)}</option>)}
            </Select>
          )}
        </Field>
      )}
      <p className="text-xs text-fg-3">{t("everyday.lock.note")}</p>
    </div>
  );
}
