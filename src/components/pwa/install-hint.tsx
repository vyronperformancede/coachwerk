"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

const DISMISS_KEY = "cw_install_dismissed";

function isStandalone() {
  // In der iOS-App (Capacitor, User-Agent-Zusatz A-I-1-iOS) gibt es nichts zu installieren
  if (navigator.userAgent.includes("A-I-1-iOS")) return true;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export function isIos() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Installationshinweis: Android/Chromium über das Browser-Ereignis, iOS mit Anleitung. Ausblendbar (nur ein Merker, keine Nutzerdaten). */
export function InstallHint({ always = false }: { always?: boolean }) {
  const { t } = useT();
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<"hidden" | "prompt" | "ios">("hidden");

  useEffect(() => {
    if (isStandalone() || (!always && localStorage.getItem(DISMISS_KEY))) return;
    const onPrompt = (e: Event) => { e.preventDefault(); setPromptEvent(e as BeforeInstallPromptEvent); setMode("prompt"); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Plattformerkennung nur im Browser möglich
    if (isIos()) setMode("ios");
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, [always]);

  if (mode === "hidden") return null;
  const dismiss = () => { localStorage.setItem(DISMISS_KEY, "1"); setMode("hidden"); };
  return (
    <div className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4" data-testid="install-hint">
      <Download className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
      <div className="min-w-0 flex-1 space-y-2 text-sm">
        <p className="font-medium text-fg">{t("pwa.installTitle")}</p>
        <p className="text-fg-2">{mode === "ios" ? t("pwa.iosInstall") : t("pwa.installText")}</p>
        {mode === "prompt" && promptEvent && (
          <Button size="sm" onClick={async () => { await promptEvent.prompt(); await promptEvent.userChoice.catch(() => null); setMode("hidden"); }}>
            {t("pwa.installButton")}
          </Button>
        )}
      </div>
      {!always && (
        <button type="button" onClick={dismiss} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-fg-3 hover:text-fg" aria-label={t("pwa.dismiss")}>
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
