"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Fingerprint, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/client";
import { passkeyDeviceName, passkeyDoneHref, passkeyErrorKey } from "@/lib/passkey";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";

const noop = () => () => {};
/** null auf dem Server, danach true/false je nach Browser. */
function useWebAuthnSupport(): boolean | null {
  return useSyncExternalStore(noop, () => typeof window.PublicKeyCredential === "function", () => null);
}

/**
 * „Mit Passkey anmelden“ (Face ID, Touch ID, Fingerabdruck, Windows Hello).
 * Zusätzlich Autofill: Das E-Mail-Feld (autocomplete="username webauthn") schlägt gespeicherte Passkeys vor.
 */
export function PasskeyLoginButton({ next }: { next?: string }) {
  const { t } = useT();
  const supported = useWebAuthnSupport();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const done = useRef(false);

  const finish = useCallback(() => {
    done.current = true;
    window.location.assign(passkeyDoneHref(next));
  }, [next]);

  // Autofill (Conditional UI): läuft still im Hintergrund, ein Klick auf die Schaltfläche bricht ihn ab
  useEffect(() => {
    if (!supported) return;
    let stopped = false;
    (async () => {
      const pkc = window.PublicKeyCredential as unknown as { isConditionalMediationAvailable?: () => Promise<boolean> };
      if (!(await pkc.isConditionalMediationAvailable?.().catch(() => false))) return;
      while (!stopped && !done.current) {
        const { data, error } = await createClient().auth.signInWithPasskey({ options: { mediation: "conditional" } });
        if (data?.session) return finish();
        // Abgelaufene Challenge neu holen; alles andere (Abbruch, Klick auf die Schaltfläche) beendet den Autofill
        if ((error as { code?: string } | null)?.code !== "webauthn_challenge_expired") return;
      }
    })();
    return () => { stopped = true; };
  }, [supported, finish]);

  if (!supported) return null;

  async function signIn() {
    setBusy(true); setError(null);
    const { data, error } = await createClient().auth.signInWithPasskey();
    if (data?.session) return finish();
    setBusy(false);
    const key = passkeyErrorKey(error);
    setError(key === "cancelled" ? "auth.passkey.cancelled" : key === "unsupported" ? "auth.passkey.unsupported" : "auth.passkey.loginFailed");
  }

  return (
    <div className="space-y-3" data-testid="passkey-login">
      {error && <Alert tone={error === "auth.passkey.cancelled" ? "info" : "warning"}>{t(error)}</Alert>}
      <Button variant="secondary" className="w-full" onClick={signIn} loading={busy} data-testid="passkey-login-button">
        <Fingerprint className="size-5" aria-hidden />
        {t("auth.passkey.login")}
      </Button>
    </div>
  );
}

type PasskeyItem = { id: string; friendly_name?: string; created_at: string; last_used_at?: string };

/** Passkeys des eigenen Kontos: hinzufügen, umbenennen, entfernen. */
export function PasskeyPanel() {
  const { t, locale } = useT();
  const supported = useWebAuthnSupport();
  const [items, setItems] = useState<PasskeyItem[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);

  const load = useCallback(() => createClient().auth.passkey.list().then(({ data, error }) => {
    setItems(error ? [] : (data ?? []));
    if (error) setError("errors.generic");
  }), []);

  useEffect(() => {
    createClient().auth.passkey.list().then(({ data, error }) => {
      setItems(error ? [] : (data ?? []));
      if (error) setError("errors.generic");
    });
  }, []);

  async function add() {
    setBusy("add"); setError(null); setNotice(null);
    const supabase = createClient();
    const { data, error } = await supabase.auth.registerPasskey();
    if (error || !data) {
      setBusy(null);
      const key = passkeyErrorKey(error);
      return setError(key === "cancelled" ? "auth.passkey.cancelled" : key === "duplicate" ? "auth.passkey.duplicate" : key === "unsupported" ? "auth.passkey.unsupported" : "auth.passkey.addFailed");
    }
    await supabase.auth.passkey.update({ passkeyId: data.id, friendlyName: passkeyDeviceName(navigator.userAgent).slice(0, 120) });
    await load();
    setBusy(null);
    setNotice("auth.passkey.added");
  }

  async function remove(id: string) {
    setError(null); setNotice(null);
    const { error } = await createClient().auth.passkey.delete({ passkeyId: id });
    if (error) setError("errors.generic");
    await load();
  }

  return (
    <div className="space-y-4" data-testid="passkey-panel">
      <p className="text-sm text-fg-2">{t("auth.passkey.intro")}</p>
      {error && <Alert tone={error === "auth.passkey.cancelled" ? "info" : "danger"}>{t(error)}</Alert>}
      {notice && <Alert tone="success">{t(notice)}</Alert>}
      {items && items.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line" data-testid="passkey-list">
          {items.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
              <Fingerprint className="size-5 shrink-0 text-gold" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{p.friendly_name || "Passkey"}</p>
                <p className="text-xs text-fg-3">
                  {t("auth.passkey.createdAt", { date: formatDate(p.created_at, locale) })}
                  {p.last_used_at ? ` · ${t("auth.passkey.lastUsed", { date: formatDate(p.last_used_at, locale) })}` : ""}
                </p>
              </div>
              <ConfirmButton
                label={<><Trash2 className="size-4" aria-hidden /><span className="sr-only">{t("auth.passkey.remove")}</span></>}
                question={t("auth.passkey.removeConfirm")}
                confirmLabel={t("auth.passkey.remove")}
                onConfirm={() => remove(p.id)}
              />
            </li>
          ))}
        </ul>
      )}
      {supported === false ? (
        <Alert tone="info">{t("auth.passkey.unsupported")}</Alert>
      ) : (
        <Button onClick={add} loading={busy === "add"} disabled={supported === null} data-testid="passkey-add">
          <Fingerprint className="size-4" aria-hidden />
          {t("auth.passkey.add")}
        </Button>
      )}
      <p className="text-xs text-fg-3">{t("auth.passkey.note")}</p>
    </div>
  );
}
