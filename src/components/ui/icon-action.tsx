"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { Button, type ButtonProps } from "./button";
import { cn } from "./cn";

const HOLD_MS = 450;
const SHOW_MS = 2200;

// Fokus-Erklärung nur bei Tastatur-Bedienung (nicht nach Tippen oder programmatischem Fokus)
let keyboardNav = false;
if (typeof window !== "undefined") {
  window.addEventListener("keydown", (e) => { if (e.key === "Tab") keyboardNav = true; }, true);
  window.addEventListener("pointerdown", () => { keyboardNav = false; }, true);
}

/**
 * Icon-Taste mit Erklärung: Am Desktop erscheint der Name beim Darüberfahren bzw. Tastatur-Fokus,
 * auf dem Handy beim langen Drücken als kleine Blase (ohne die Aktion auszulösen).
 */
export function IconAction({ label, children, onClick, className, ...rest }: Omit<ButtonProps, "aria-label" | "title"> & { label: string }) {
  const [show, setShow] = useState(false);
  const hold = useRef<number | null>(null);
  const hide = useRef<number | null>(null);
  const longPressed = useRef(false);

  useEffect(() => () => {
    if (hold.current) window.clearTimeout(hold.current);
    if (hide.current) window.clearTimeout(hide.current);
  }, []);

  const cancelHold = () => {
    if (hold.current) window.clearTimeout(hold.current);
    hold.current = null;
  };

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    longPressed.current = false;
    cancelHold();
    if (e.pointerType === "mouse") return;
    // Loslassen oder Scrollen irgendwo auf der Seite bricht das lange Drücken ab
    const stop = () => {
      cancelHold();
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("scroll", stop, true);
    };
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("scroll", stop, true);
    hold.current = window.setTimeout(() => {
      longPressed.current = true;
      setShow(true);
      if (hide.current) window.clearTimeout(hide.current);
      hide.current = window.setTimeout(() => setShow(false), SHOW_MS);
    }, HOLD_MS);
  };

  const showSoon = () => {
    cancelHold();
    hold.current = window.setTimeout(() => setShow(true), HOLD_MS);
  };
  const hideNow = () => {
    cancelHold();
    setShow(false);
  };

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (longPressed.current) {
      // Langes Drücken erklärt nur – keine Aktion auslösen
      longPressed.current = false;
      e.preventDefault();
      return;
    }
    onClick?.(e);
  };

  return (
    <span className="relative inline-flex">
      <Button size="sm" variant="ghost" {...rest} aria-label={label}
        className={cn("[-webkit-touch-callout:none]", className)}
        onPointerDown={onPointerDown} onPointerUp={cancelHold} onPointerCancel={cancelHold}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") showSoon(); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") hideNow(); else cancelHold(); }}
        onFocus={() => { if (keyboardNav) showSoon(); }} onBlur={hideNow}
        onContextMenu={(e) => e.preventDefault()} onClick={handleClick}>
        {children}
      </Button>
      {show && (
        <span role="tooltip" data-testid="icon-action-hint"
          className="pointer-events-none absolute right-0 top-full z-20 mt-1 whitespace-nowrap rounded-md border border-line bg-surface-2 px-2 py-1 text-xs text-fg shadow-lg">
          {label}
        </span>
      )}
    </span>
  );
}
