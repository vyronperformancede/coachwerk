"use client";

import type { OfflinePack } from "./plan-pack";

/**
 * Vorbereitete Trainingswoche für „Training ohne Netz“ (IndexedDB, nur auf diesem Gerät).
 * Wird beim Abmelden per Clear-Site-Data ("storage") gelöscht.
 */
const DB_NAME = "cw-offline-plan";
const STORE = "pack";
const KEY = "current";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const available = () => typeof indexedDB !== "undefined";

export async function getOfflinePack(): Promise<OfflinePack | null> {
  if (!available()) return null;
  try {
    const db = await open();
    return await new Promise<OfflinePack | null>((resolve, reject) => {
      const t = db.transaction(STORE, "readonly");
      const req = t.objectStore(STORE).get(KEY);
      t.oncomplete = () => { db.close(); resolve((req.result as OfflinePack | undefined) ?? null); };
      t.onerror = () => { db.close(); reject(t.error); };
    });
  } catch { return null; }
}

export async function putOfflinePack(pack: OfflinePack | null): Promise<boolean> {
  if (!available()) return false;
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction(STORE, "readwrite");
      if (pack) t.objectStore(STORE).put(pack, KEY); else t.objectStore(STORE).delete(KEY);
      t.oncomplete = () => { db.close(); resolve(); };
      t.onerror = () => { db.close(); reject(t.error); };
    });
    return true;
  } catch { return false; }
}

/** Service Worker bitten, die Offline-Trainingsseite samt Skripten zwischenzuspeichern. */
export async function warmOfflineTrainer(): Promise<boolean> {
  if (!("serviceWorker" in navigator)) return false;
  const reg = await navigator.serviceWorker.ready.catch(() => null);
  const sw = reg?.active;
  if (!sw) return false;
  return new Promise<boolean>((resolve) => {
    const ch = new MessageChannel();
    const timer = setTimeout(() => resolve(false), 15_000);
    ch.port1.onmessage = (e) => { clearTimeout(timer); resolve(e.data === true); };
    sw.postMessage({ type: "CACHE_OFFLINE_TRAINER" }, [ch.port2]);
  });
}
