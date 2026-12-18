// Beispieldaten für Geräte-Gedächtnis und eigene Belohnungen der Selbst-Trackerin
// (Hilfe-Screenshots und Funktionsvideos); nur lokal, fiktiv.
import { randomUUID } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const plus = (n) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

const MACHINES = {
  de: [["back-squat", "Sicherungen auf Loch 9, Stange auf Loch 12", "FitX Mitte"], ["bench-press", "Bank auf Stufe 2, Griff zwei Finger vom Ring", "FitX Mitte"],
    ["leg-press", "Sitz 4, Füße oben auf der Platte", "FitX Mitte"], ["lat-pulldown", "Oberschenkelpolster 3, breiter Griff", ""]],
  en: [["back-squat", "Safeties at hole 9, bar at hole 12", "Downtown gym"], ["bench-press", "Bench at level 2, grip two fingers from the ring", "Downtown gym"],
    ["leg-press", "Seat 4, feet high on the platform", "Downtown gym"], ["lat-pulldown", "Thigh pad 3, wide grip", ""]],
  tr: [["back-squat", "Emniyetler 9. delikte, bar 12. delikte", "Merkez salon"], ["bench-press", "Sehpa 2. kademede, tutuş halkadan iki parmak", "Merkez salon"],
    ["leg-press", "Koltuk 4, ayaklar platformun üstünde", "Merkez salon"], ["lat-pulldown", "Uyluk pedi 3, geniş tutuş", ""]],
};
const REWARDS = {
  de: [["Neue Laufschuhe", "workouts", 12, -30, false], ["Massage im Wellnessbad", "training_minutes", 1500, -30, false], ["Lieblingsessen beim Italiener", "run_km", 40, -45, false], ["Neue Kopfhörer", "workouts", 8, -60, true]],
  en: [["New running shoes", "workouts", 12, -30, false], ["Massage at the spa", "training_minutes", 1500, -30, false], ["Favourite meal at the Italian place", "run_km", 40, -45, false], ["New headphones", "workouts", 8, -60, true]],
  tr: [["Yeni koşu ayakkabısı", "workouts", 12, -30, false], ["Spa'da masaj", "training_minutes", 1500, -30, false], ["İtalyan restoranında en sevdiğim yemek", "run_km", 40, -45, false], ["Yeni kulaklık", "workouts", 8, -60, true]],
};

export async function seedGymTools(admin, { org, clientId, locale = "de" }) {
  must(await admin.from("machine_settings").delete().eq("client_id", clientId), "machine delete");
  for (const [slug, settings, gym] of MACHINES[locale] ?? MACHINES.de) {
    const ex = (await admin.from("exercises").select("id").is("organization_id", null).eq("slug", slug).maybeSingle()).data;
    if (!ex) continue;
    must(await admin.from("machine_settings").insert({ id: randomUUID(), organization_id: org, client_id: clientId, exercise_id: ex.id, gym, settings }), "machine");
  }
  must(await admin.from("client_rewards").delete().eq("client_id", clientId), "rewards delete");
  for (const [title, metric, target, start, claimed] of REWARDS[locale] ?? REWARDS.de) {
    must(await admin.from("client_rewards").insert({ id: randomUUID(), organization_id: org, client_id: clientId, title, metric, target, starts_on: plus(start),
      claimed_at: claimed ? new Date(Date.now() - 20 * 86_400_000).toISOString() : null }), "reward");
  }
}
