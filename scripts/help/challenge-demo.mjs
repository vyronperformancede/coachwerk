// Beispieldaten für Team-Challenges (Hilfe-Screenshots, Funktionsvideos): eine laufende Schritte-Challenge mit
// zwei Teams, Live-Rangliste und Schritten der letzten Tage. Nur lokal, fiktive Daten.
import { randomUUID } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

export const CHALLENGE_NAMES = {
  title: { de: "100.000 Schritte – Team-Duell", en: "100,000 steps – team duel", tr: "100.000 adım – takım düellosu" },
  description: {
    de: "Zwei Wochen, zwei Teams: Wer sammelt im Schnitt die meisten Schritte?",
    en: "Two weeks, two teams: who collects the most steps on average?",
    tr: "İki hafta, iki takım: Ortalamada en çok adımı kim toplayacak?",
  },
  gold: { de: "Team Gold", en: "Team Gold", tr: "Altın Takım" },
  blue: { de: "Team Blau", en: "Team Blue", tr: "Mavi Takım" },
};

// Zusätzliche fiktive Teilnehmende (archiviert, damit sie in Kundenlisten nicht auftauchen)
const EXTRA = [["Kim", "Demo"], ["Ali", "Demo"], ["Nora", "Demo"], ["Ben", "Demo"], ["Eva", "Demo"]];
const iso = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** Legt die Demo-Challenge (neu) an und gibt ihre ID zurück. */
export async function seedTeamChallenge(admin, { org, coachUserId }) {
  const titles = Object.values(CHALLENGE_NAMES.title);
  must(await admin.from("challenges").delete().eq("organization_id", org).in("title", titles), "alte Demo-Challenge");
  const named = must(await admin.from("clients").select("id, first_name").eq("organization_id", org).in("first_name", ["Lena", "Tom", "Sara"]), "Demo-Kunden");
  const byName = Object.fromEntries(named.map((c) => [c.first_name, c.id]));
  for (const [first, last] of EXTRA) {
    const exists = (await admin.from("clients").select("id").eq("organization_id", org).eq("first_name", first).eq("last_name", last).maybeSingle()).data;
    byName[first] = exists?.id ?? must(await admin.from("clients").insert({
      id: randomUUID(), organization_id: org, first_name: first, last_name: last, status: "archived", archived_at: new Date().toISOString(),
    }).select("id").single(), `Kunde ${first}`).id;
  }
  const id = randomUUID(), gold = randomUUID(), blue = randomUUID();
  must(await admin.from("challenges").insert({
    id, organization_id: org, title: CHALLENGE_NAMES.title.de, description: CHALLENGE_NAMES.description.de, metric: "steps", target: 100000,
    starts_on: iso(-9), ends_on: iso(4), status: "active", leaderboard: "names", team_mode: "choose", team_scoring: "avg", created_by: coachUserId,
  }), "Challenge");
  must(await admin.from("challenge_teams").insert([
    { id: gold, challenge_id: id, organization_id: org, name: CHALLENGE_NAMES.gold.de, color: "gold" },
    { id: blue, challenge_id: id, organization_id: org, name: CHALLENGE_NAMES.blue.de, color: "blue" },
  ]), "Teams");
  // Name, Team, Tagesschnitt Schritte, Anzeigename zeigen, ausgeblendet
  const plan = [
    ["Lena", gold, 9800, true, false], ["Tom", blue, 8400, true, false], ["Sara", gold, 7100, true, false],
    ["Kim", blue, 11200, true, false], ["Ali", gold, 6300, true, false], ["Nora", blue, 10100, false, false],
    ["Ben", blue, 5200, true, true], ["Eva", gold, 8900, true, false],
  ];
  must(await admin.from("challenge_participants").insert(plan.map(([name, team, , show, hidden]) => ({
    challenge_id: id, client_id: byName[name], organization_id: org, alias: name, show_name: show, hidden, team_id: team,
  }))), "Teilnehmende");
  // Schritte je Tag (deterministisch), vorhandene Schritte im Zeitraum ersetzen
  const ids = plan.map(([name]) => byName[name]);
  must(await admin.from("body_measurements").delete().in("client_id", ids).eq("metric_key", "steps").gte("measured_on", iso(-9)), "alte Schritte");
  const rows = [];
  plan.forEach(([name, , avg], i) => {
    for (let d = -9; d <= 0; d++) {
      const wiggle = Math.round(Math.sin((d + 3) * (i + 2)) * 2200);
      rows.push({ id: randomUUID(), organization_id: org, client_id: byName[name], metric_key: "steps", measured_on: iso(d), value: Math.max(1500, avg + wiggle) });
    }
  });
  must(await admin.from("body_measurements").insert(rows), "Schritte");
  return id;
}

/** Titel, Beschreibung und Teamnamen in die Sprache der Aufnahme bringen. */
export async function localizeChallenges(admin, locale) {
  const titles = Object.values(CHALLENGE_NAMES.title);
  const list = (await admin.from("challenges").select("id").in("title", titles)).data ?? [];
  for (const c of list) {
    await admin.from("challenges").update({ title: CHALLENGE_NAMES.title[locale], description: CHALLENGE_NAMES.description[locale] }).eq("id", c.id);
    await admin.from("challenge_teams").update({ name: CHALLENGE_NAMES.gold[locale] }).eq("challenge_id", c.id).eq("color", "gold");
    await admin.from("challenge_teams").update({ name: CHALLENGE_NAMES.blue[locale] }).eq("challenge_id", c.id).eq("color", "blue");
  }
}
