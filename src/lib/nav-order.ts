/** Persönliche Menü-Reihenfolge (Coach-Portal). Reine Funktionen, von Server und Client genutzt. */

export const NAV_ORDER_MAX = 60;
const PATH = /^\/app(\/[a-z0-9-]{1,40}){0,3}$/;
const CLIENT_PATH = /^\/kunde(\/[a-z0-9-]{1,40}){0,3}$/;

export function isNavPath(v: string): boolean {
  return PATH.test(v);
}

/** Pfad der Kunden-App (Klienten und Selbst-Tracker), gespeichert in profiles.client_nav_order. */
export function isClientNavPath(v: string): boolean {
  return CLIENT_PATH.test(v);
}

/**
 * Sortiert Menüpunkte nach der gespeicherten Reihenfolge. Unbekannte Pfade werden ignoriert;
 * Menüpunkte, die nicht in der Reihenfolge stehen (z. B. neue Module oder ein neu freigeschalteter Tarif),
 * erscheinen hinter ihrem Vorgänger aus der Standardreihenfolge (bzw. am Anfang).
 */
export function applyNavOrder<T extends { href: string }>(items: T[], order: readonly string[] | null | undefined): T[] {
  if (!order || order.length === 0) return items;
  const rank = new Map<string, number>();
  order.forEach((h, i) => { if (!rank.has(h)) rank.set(h, i); });
  const result = items.filter((i) => rank.has(i.href)).sort((a, b) => rank.get(a.href)! - rank.get(b.href)!);
  items.forEach((item, idx) => {
    if (rank.has(item.href)) return;
    // Hinter dem nächsten Vorgänger einordnen, der bereits platziert ist
    let pos = 0;
    for (let p = idx - 1; p >= 0; p--) {
      const at = result.indexOf(items[p]);
      if (at >= 0) { pos = at + 1; break; }
    }
    result.splice(pos, 0, item);
  });
  return result;
}

/** Element von `from` nach `to` verschieben (neue Liste). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}
