import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadChurnRadar } from "@/server/churn-radar";
import { buildTodayList, isBirthday, type TodayItem } from "@/lib/coach-tools/today-list";

/** M16: Heute-Liste für das Coach-Dashboard. Alles per RLS auf die sichtbaren Kunden begrenzt. */
export async function loadTodayList(orgId: string, today: string, opts: { checkins: boolean; clients: boolean }) {
  const supabase = await createClient();
  const [clientsRes, checkinsRes, questionsRes, memoriesRes, radar] = await Promise.all([
    supabase.from("clients").select("id, first_name, last_name, birth_date").eq("organization_id", orgId).eq("status", "active").limit(2000),
    opts.checkins
      ? supabase.from("checkins").select("id, client_id, status, due_date").eq("organization_id", orgId)
        .or(`status.eq.submitted,and(status.eq.open,due_date.lt.${today})`).limit(200)
      : Promise.resolve({ data: [] as { id: string; client_id: string; status: string; due_date: string | null }[] }),
    supabase.from("client_questions").select("client_id").eq("organization_id", orgId).eq("status", "open").limit(500),
    supabase.from("client_memories").select("client_id, body, remind_on").eq("organization_id", orgId).eq("remind_on", today).limit(100),
    opts.clients ? loadChurnRadar(orgId).catch(() => []) : Promise.resolve([]),
  ]);
  const clients = new Map((clientsRes.data ?? []).map((c) => [c.id, c]));
  const name = (id: string) => { const c = clients.get(id); return c ? [c.first_name, c.last_name].filter(Boolean).join(" ") : null; };
  const items: TodayItem[] = [];
  const seenCheckin = new Set<string>();
  for (const k of checkinsRes.data ?? []) {
    const n = name(k.client_id); if (!n) continue;
    // pro Kunde und Art nur ein Eintrag (mehrere überfällige Check-ins = eine Nachfrage)
    const key = `${k.status}:${k.client_id}`; if (seenCheckin.has(key)) continue; seenCheckin.add(key);
    items.push({ kind: k.status === "submitted" ? "checkinReview" : "checkinOverdue", clientId: k.client_id, name: n, href: `/app/check-ins/${k.id}` });
  }
  for (const e of radar) {
    if (e.level !== "high" || e.contactedRecently) continue;
    items.push({ kind: "churn", clientId: e.clientId, name: e.name, href: `/app/kunden/${e.clientId}` });
  }
  const questions = new Map<string, number>();
  for (const q of questionsRes.data ?? []) questions.set(q.client_id, (questions.get(q.client_id) ?? 0) + 1);
  for (const [id, count] of questions) { const n = name(id); if (n) items.push({ kind: "question", clientId: id, name: n, href: `/app/kunden/${id}#fragen`, count }); }
  for (const m of memoriesRes.data ?? []) { const n = name(m.client_id); if (n) items.push({ kind: "memory", clientId: m.client_id, name: n, href: `/app/kunden/${m.client_id}#gedaechtnis`, detail: m.body }); }
  for (const c of clients.values()) if (c.birth_date && isBirthday(c.birth_date, today)) items.push({ kind: "birthday", clientId: c.id, name: name(c.id)!, href: `/app/kunden/${c.id}` });
  return buildTodayList(items);
}
