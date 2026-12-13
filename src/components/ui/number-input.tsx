"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Input } from "./form";

/** "7,5" / "7.5" → 7.5; leer oder ungültig → null. */
export function parseDecimal(raw: string): number | null {
  const s = raw.trim().replace(",", ".");
  if (s === "" || s === "." || s === "-") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * Zahlenfeld, das beim Tippen den eingegebenen Text behält (auch leer, "7," oder "4") und den Wert nur
 * übernimmt, wenn er gültig ist (min–max). Beim Verlassen springt es auf den zuletzt gültigen Wert zurück.
 * Verhindert, dass ein geleertes Feld sofort auf das Minimum springt oder aus "7,5" eine 75 wird.
 */
export function NumberInput({ value, onValue, min = -Infinity, max = Infinity, integer = false, className, ...rest }: {
  value: number; onValue: (v: number) => void; min?: number; max?: number; integer?: boolean; className?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "min" | "max">) {
  const [text, setText] = useState(String(value));
  // Externe Änderungen übernehmen (während des Renderns), solange das Feld nicht schon diesen Wert zeigt
  const [prev, setPrev] = useState(value);
  if (prev !== value) { setPrev(value); if (parseDecimal(text) !== value) setText(String(value)); }
  const valid = (v: number | null): v is number => v !== null && v >= min && v <= max && (!integer || Number.isInteger(v));
  return (
    <Input {...rest} className={className} type="text" inputMode={integer ? "numeric" : "decimal"} value={text}
      aria-invalid={!valid(parseDecimal(text)) || undefined}
      onChange={(e) => { setText(e.target.value); const v = parseDecimal(e.target.value); if (valid(v)) onValue(v); }}
      onBlur={(e) => { if (!valid(parseDecimal(text))) setText(String(value)); rest.onBlur?.(e); }} />
  );
}
