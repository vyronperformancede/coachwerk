/** Browser-seitiger Direkt-Upload mit Fortschritt (siehe /api/files/direct). */
export type DirectScope = "analysis_video" | "analysis_audio" | "screen_recording" | "lab_report";

export async function directUpload(
  blob: Blob, opts: { scope: DirectScope; clientId?: string; onProgress?: (fraction: number) => void; signal?: AbortSignal },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const mime = (blob.type || "").split(";")[0] || "video/webm";
  const post = (body: unknown) => fetch("/api/files/direct", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: opts.signal });
  const start = await post({ action: "start", scope: opts.scope, clientId: opts.clientId, size: blob.size, mime }).catch(() => null);
  const s = await start?.json().catch(() => null);
  if (!start?.ok || !s?.url) return { ok: false, error: s?.error ?? "files.errorUpload" };
  const uploaded = await new Promise<boolean>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", s.url);
    xhr.setRequestHeader("Content-Type", mime);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) opts.onProgress?.(e.loaded / e.total); };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.onabort = () => resolve(false);
    opts.signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(blob);
  });
  if (!uploaded) {
    await fetch(`/api/files/${s.id}`, { method: "DELETE" }).catch(() => null);
    return { ok: false, error: "files.errorUpload" };
  }
  const done = await post({ action: "complete", id: s.id }).catch(() => null);
  const d = await done?.json().catch(() => null);
  return done?.ok && d?.id ? { ok: true, id: d.id } : { ok: false, error: d?.error ?? "files.errorUpload" };
}
