"use client";
import { useSyncExternalStore } from "react";

/** Gemeinsamer Speicherstatus zwischen Builder und Veröffentlichen-Formular. */
export type SaveStatus = "saved" | "dirty" | "saving" | "error";
let status: SaveStatus = "saved";
const listeners = new Set<() => void>();

export function setSaveStatus(next: SaveStatus) {
  if (status === next) return;
  status = next;
  listeners.forEach((l) => l());
}

export function useSaveStatus() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => status,
    () => "saved" as SaveStatus,
  );
}
