"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Mic, Square } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { DICTATION_ACK_KEY, dictationLang, type DictationMode } from "@/lib/dictation";

/**
 * Spracheingabe (Diktat) für Textfelder über die Web Speech API des Browsers.
 * - Es wird kein Audio gespeichert oder an die Plattform gesendet; der Browser liefert nur Text.
 * - Modus „local“: nur Erkennung direkt auf dem Gerät (processLocally, wo der Browser das anbietet).
 * - Modus „cloud“: bevorzugt auf dem Gerät, sonst über den Spracherkennungsdienst des Browser-Herstellers.
 * - Vor der ersten Nutzung auf einem Gerät erscheint ein Datenschutzhinweis.
 * Ohne Browser-Unterstützung wird nichts angezeigt (keine funktionslosen Knöpfe).
 */

// Minimaltypen: Web Speech API ist (noch) nicht in lib.dom enthalten
interface RecognitionResult { isFinal: boolean; 0: { transcript: string } }
interface RecognitionEvent { resultIndex: number; results: ArrayLike<RecognitionResult> }
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean; processLocally?: boolean;
  onresult: ((e: RecognitionEvent) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type Availability = "available" | "downloadable" | "downloading" | "unavailable";
interface RecognitionCtor {
  new (): Recognition;
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<Availability>;
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<boolean>;
}

function ctor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Offizielle Chrome-/Edge-Builds liefern die Erkennung auf dem Gerät mit. In anderen Chromium-Ableitungen
 * (z. B. Headless, Electron, Brave) kann schon die Abfrage `available()` den Tab abstürzen lassen – dort nicht fragen.
 */
function hasOnDeviceService(): boolean {
  const brands = (navigator as unknown as { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands ?? [];
  return brands.some((b) => b.brand === "Google Chrome" || b.brand === "Microsoft Edge");
}

/** Erkennung auf dem Gerät möglich? (nur Browser mit SpeechRecognition.available, z. B. aktuelle Chrome-Versionen) */
async function localAvailability(C: RecognitionCtor, lang: string): Promise<Availability> {
  if (!C.available || !hasOnDeviceService()) return "unavailable";
  try { return await C.available({ langs: [lang], processLocally: true }); } catch { return "unavailable"; }
}

function insertText(el: HTMLTextAreaElement | HTMLInputElement, text: string) {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const before = el.value.slice(0, start);
  const sep = before && !/\s$/.test(before) ? " " : "";
  const insert = sep + text.trim();
  const max = el.maxLength > 0 ? el.maxLength : Infinity;
  const next = (before + insert + el.value.slice(end)).slice(0, max);
  // Wert über den nativen Setter setzen, damit React/Formulare die Änderung mitbekommen
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, next);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  const caret = Math.min(next.length, before.length + insert.length);
  el.setSelectionRange(caret, caret);
}

export function DictationButton({ target, mode, startLabel }: { target: RefObject<HTMLTextAreaElement | HTMLInputElement | null>; mode: DictationMode; startLabel?: MessageKey }) {
  const { t, locale } = useT();
  const lang = dictationLang(locale);
  const [state, setState] = useState<"checking" | "ready" | "download" | "unsupported">("checking");
  const [onDevice, setOnDevice] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [notice, setNotice] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const rec = useRef<Recognition | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const C = ctor();
      if (!C || mode === "off") { if (!cancelled) setState("unsupported"); return; }
      const local = await localAvailability(C, lang);
      if (cancelled) return;
      if (local === "available") { setOnDevice(true); setState("ready"); return; }
      if (mode === "local") { setState(local === "downloadable" || local === "downloading" ? "download" : "unsupported"); return; }
      setOnDevice(false);
      setState("ready");
    })();
    return () => { cancelled = true; };
  }, [lang, mode]);
  useEffect(() => () => rec.current?.abort(), []);

  if (mode === "off" || state === "checking") return null;
  if (state === "unsupported") {
    // Nur im Modus „nur auf dem Gerät“ erklären, warum es fehlt; ohne Browser-Unterstützung sonst nichts anzeigen
    return mode === "local" && ctor() ? <p className="text-xs text-fg-3">{t("bizTools.dictation.localUnavailable")}</p> : null;
  }

  const install = async () => {
    const C = ctor();
    setError(undefined);
    try {
      const ok = await C?.install?.({ langs: [lang], processLocally: true });
      if (ok) { setOnDevice(true); setState("ready"); } else setError("bizTools.dictation.installFailed");
    } catch { setError("bizTools.dictation.installFailed"); }
  };

  // Hinweis getrennt je Verarbeitungsart bestätigen (Gerät bzw. Dienst des Browser-Herstellers)
  const ackKey = `${DICTATION_ACK_KEY}:${onDevice ? "local" : "cloud"}`;
  const start = () => {
    const C = ctor();
    const el = target.current;
    if (!C || !el) return;
    if (typeof localStorage !== "undefined" && localStorage.getItem(ackKey) !== "1") { setNotice(true); return; }
    setError(undefined);
    const r = new C();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    if (onDevice) r.processLocally = true;
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) insertText(el, res[0].transcript);
        else live += res[0].transcript;
      }
      setInterim(live);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") setError("bizTools.dictation.micDenied");
      else if (e.error !== "aborted" && e.error !== "no-speech") setError("bizTools.dictation.failed");
    };
    r.onend = () => { setListening(false); setInterim(""); rec.current = null; };
    try {
      r.start();
      rec.current = r;
      setListening(true);
      el.focus();
    } catch { setError("bizTools.dictation.failed"); }
  };
  const stop = () => rec.current?.stop();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {state === "download" ? (
          <Button type="button" variant="secondary" size="sm" onClick={install}><Mic className="size-4" aria-hidden />{t("bizTools.dictation.install")}</Button>
        ) : listening ? (
          <Button type="button" variant="secondary" size="sm" onClick={stop}><Square className="size-4" aria-hidden />{t("bizTools.dictation.stop")}</Button>
        ) : (
          <Button type="button" variant="secondary" size="sm" onClick={start}><Mic className="size-4" aria-hidden />{t(startLabel ?? "bizTools.dictation.start")}</Button>
        )}
        <span className="text-xs text-fg-3">{onDevice ? t("bizTools.dictation.onDevice") : state === "ready" ? t("bizTools.dictation.viaBrowser") : null}</span>
      </div>
      {listening && <p role="status" aria-live="polite" className="text-sm text-fg-2">{interim ? `… ${interim}` : t("bizTools.dictation.listening")}</p>}
      {error && <p role="alert" className="text-sm text-danger">{t(error)}</p>}
      {notice && (
        <div role="dialog" aria-modal="false" aria-labelledby="dictation-notice-title" className="space-y-2 rounded-lg border border-gold/40 bg-gold/5 p-3 text-sm">
          <p id="dictation-notice-title" className="font-medium">{t("bizTools.dictation.noticeTitle")}</p>
          <p className="text-fg-2">{onDevice ? t("bizTools.dictation.noticeLocal") : t("bizTools.dictation.noticeCloud")}</p>
          <p className="text-fg-2">{t("bizTools.dictation.noticeCheck")}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setNotice(false)}>{t("common.cancel")}</Button>
            <Button type="button" size="sm" onClick={() => { localStorage.setItem(ackKey, "1"); setNotice(false); setTimeout(start, 0); }}>
              {t("bizTools.dictation.accept")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
