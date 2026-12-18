"use client";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Fingerprint, Lock } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/client";
import { passkeyErrorKey } from "@/lib/passkey";
import { LOCK_ACTIVE_KEY, LOCK_KEY, LOCK_SEEN_KEY, parseLock, shouldLock } from "@/lib/app-lock";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";

const readSeen = () => { const n = Number(localStorage.getItem(LOCK_SEEN_KEY)); return n > 0 ? n : null; };
const isActive = () => localStorage.getItem(LOCK_ACTIVE_KEY) === "1";
/** Letzte Nutzung merken, aber nie, solange gesperrt ist (sonst hebt Neu laden die Sperre auf). */
const markSeen = () => { try { if (!isActive()) localStorage.setItem(LOCK_SEEN_KEY, String(Date.now())); } catch { /* voll/privat */ } };

/**
 * App-Sperre (Sichtschutz) für dieses Gerät: Nach der eingestellten Zeit ohne Nutzung legt sich eine Sperre über die App.
 * Entsperren nur mit einem Passkey desselben Kontos (Face ID, Fingerabdruck, Geräte-PIN).
 */
export function AppLock({ userId }: { userId: string }) {
  const { t } = useT();
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const check = useCallback(() => {
    const s = parseLock(localStorage.getItem(LOCK_KEY), userId);
    if (!s) { localStorage.removeItem(LOCK_ACTIVE_KEY); return; }
    if (shouldLock(s, readSeen(), Date.now(), isActive())) {
      try { localStorage.setItem(LOCK_ACTIVE_KEY, "1"); } catch { /* voll/privat */ }
      setLocked(true);
    } else markSeen();
  }, [userId]);

  useEffect(() => {
    check(); // eslint-disable-line react-hooks/set-state-in-effect -- Sperrzustand hängt an localStorage, erst nach dem Mounten bekannt
    const onVis = () => { if (document.visibilityState === "hidden") markSeen(); else check(); };
    const onHide = () => markSeen();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    const id = setInterval(() => { if (document.visibilityState === "visible" && parseLock(localStorage.getItem(LOCK_KEY), userId)) markSeen(); }, 15_000);
    return () => { document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pagehide", onHide); clearInterval(id); };
  }, [check, userId]);

  // Solange gesperrt: kein Weiterlaufen der Zeit, Seite darunter nicht bedienbar
  useEffect(() => {
    if (!locked) return;
    const others = [...document.body.children].filter((el) => !el.hasAttribute("data-app-lock") && !el.hasAttribute("inert"));
    others.forEach((el) => el.setAttribute("inert", ""));
    return () => others.forEach((el) => el.removeAttribute("inert"));
  }, [locked]);

  if (!locked) return null;

  async function unlock() {
    setBusy(true); setError(null);
    const { data, error: err } = await createClient().auth.signInWithPasskey();
    setBusy(false);
    if (data?.session) {
      if (data.session.user.id !== userId) { setError("everyday.lock.otherAccount"); return; }
      localStorage.removeItem(LOCK_ACTIVE_KEY);
      markSeen();
      setLocked(false);
      return;
    }
    setError(passkeyErrorKey(err) === "cancelled" ? "auth.passkey.cancelled" : "everyday.lock.failed");
  }

  return createPortal(
    <div data-app-lock="" role="dialog" aria-modal="true" aria-labelledby="app-lock-title" data-testid="app-lock"
      className="fixed inset-0 z-[200] grid place-items-center bg-bg/90 p-6 backdrop-blur-2xl">
      <div className="w-full max-w-sm space-y-4 text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-full border border-gold/60 text-gold"><Lock className="size-7" aria-hidden /></span>
        <h2 id="app-lock-title" className="text-xl font-semibold">{t("everyday.lock.lockedTitle")}</h2>
        <p className="text-sm text-fg-2">{t("everyday.lock.lockedText")}</p>
        {error && <Alert tone="warning">{t(error)}</Alert>}
        <Button className="w-full" onClick={unlock} loading={busy} data-testid="app-unlock"><Fingerprint className="size-5" aria-hidden />{t("everyday.lock.unlock")}</Button>
        <form action="/auth/signout" method="post">
          <Button type="submit" variant="ghost" className="w-full">{t("everyday.lock.signOut")}</Button>
        </form>
      </div>
    </div>,
    document.body,
  );
}
