// Beispieldaten für Haltungs-Check und Fortschritts-Zeitraffer der Selbst-Trackerin (gezeichnete Silhouetten,
// keine echten Personen). Nur lokal, wiederholbar.
import { randomUUID } from "node:crypto";
import { figure } from "./social-post-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;
const dayAgo = (d) => new Date(Date.now() - d * DAY).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });

export async function seedEverydayMore(sb, { org, clientId, userId }) {
  // Haltungs-Checks: vorne und seitlich, mit Verbesserung
  must(await sb.from("posture_checks").delete().eq("client_id", clientId), "alte Checks");
  const checks = [
    [40, { view: "side", head_forward: 24.5, shoulder_forward: 11.2, score: 64 }],
    [20, { view: "side", head_forward: 17.8, shoulder_forward: 8.4, score: 83 }],
    [3, { view: "front", shoulder_tilt: 2.6, hip_tilt: -0.8, head_shift: 3.1, score: 96 }],
  ];
  for (const [d, c] of checks) {
    must(await sb.from("posture_checks").insert({ id: randomUUID(), organization_id: org, client_id: clientId, created_at: new Date(Date.now() - d * DAY).toISOString(), ...c }), "Check");
  }
  // Fortschrittsfotos (vorne) für den Zeitraffer
  const old = must(await sb.from("progress_photos").select("file_id").eq("client_id", clientId), "alte Fotos");
  for (const p of old) {
    const f = (await sb.from("files").select("path").eq("id", p.file_id).maybeSingle()).data;
    if (f) await sb.storage.from("client-files").remove([f.path]);
    await sb.from("files").delete().eq("id", p.file_id);
  }
  for (const [d, w, tone] of [[84, 340, "#3a3d46"], [63, 318, "#3b3c42"], [42, 296, "#3d3b3c"], [21, 272, "#3e3a35"], [1, 250, "#3f3a30"]]) {
    const id = randomUUID();
    const bytes = await figure(w, tone);
    const path = `${org}/${clientId}/progress_photo/${id}.jpg`;
    must(await sb.from("files").insert({ id, organization_id: org, client_id: clientId, uploaded_by: userId, purpose: "progress_photo", path, mime_type: "image/jpeg", size_bytes: bytes.length, width: 900, height: 1200 }), "Datei");
    must(await sb.storage.from("client-files").upload(path, bytes, { contentType: "image/jpeg", upsert: true }), "Upload");
    must(await sb.from("files").update({ status: "ready" }).eq("id", id), "Status");
    must(await sb.from("progress_photos").insert({ organization_id: org, client_id: clientId, file_id: id, view: "front", taken_on: dayAgo(d), created_by: userId }), "Foto");
  }
}
