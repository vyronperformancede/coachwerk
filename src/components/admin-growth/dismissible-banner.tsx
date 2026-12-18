"use client";

import { useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/feedback";

const KEY = "cw-banners-hidden";
const noop = () => () => {};

function hiddenIds(): string[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]; } catch { return []; }
}

/** Banner, den man auf diesem Gerät wegklicken kann (gespeichert in localStorage, ohne Server). */
export function DismissibleBanner({ id, tone, message }: { id: string; tone: "info" | "warning" | "success"; message: string }) {
  const { t } = useT();
  // Server und erster Render: ausgeblendet, danach Stand aus localStorage (kein Aufblitzen weggeklickter Banner)
  const stored = useSyncExternalStore(noop, () => hiddenIds().includes(id), () => true);
  const [dismissed, setDismissed] = useState(false);
  if (stored || dismissed) return null;
  const dismiss = () => {
    localStorage.setItem(KEY, JSON.stringify([...hiddenIds(), id].slice(-50)));
    setDismissed(true);
  };
  return (
    <div className="relative mb-4" data-testid="targeted-banner">
      <Alert tone={tone} className="pr-12"><span className="whitespace-pre-line">{message}</span></Alert>
      <button type="button" onClick={dismiss} aria-label={t("adminGrowth.banners.dismiss")}
        className="absolute right-1 top-1 inline-flex size-10 items-center justify-center rounded-md text-fg-3 hover:text-fg">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
