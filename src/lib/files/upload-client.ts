/** Browser-Helfer: lädt eine Datei über /api/files/upload hoch (Prüfung serverseitig). */
export type UploadScope = "progress_photo" | "meal_photo" | "checkin_image" | "checkin_file" | "checkin_feedback_audio" | "checkin_feedback_video"
  | "message_image" | "message_file" | "message_audio" | "message_video" | "library_file"
  | "client_avatar" | "own_avatar";

/** `target`: Kunden-ID (Kundendateien), Unterhaltungs-ID (Scopes message_*) bzw. Bibliothekseintrag (library_file). */
export async function uploadFile(file: Blob, scope: UploadScope, target?: string, filename = "upload"): Promise<{ id: string; mime: string } | { error: string }> {
  const form = new FormData();
  form.append("file", file, filename);
  form.append("scope", scope);
  if (target) form.append(scope.startsWith("message_") ? "conversationId" : scope === "library_file" ? "libraryItemId" : "clientId", target);
  try {
    const res = await fetch("/api/files/upload", { method: "POST", body: form, credentials: "same-origin" });
    const body = (await res.json().catch(() => ({}))) as { id?: string; mime?: string; error?: string };
    if (!res.ok || !body.id) return { error: body.error ?? "files.errorUpload" };
    return { id: body.id, mime: body.mime ?? "" };
  } catch {
    return { error: "files.errorUpload" };
  }
}

export async function deleteFile(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/files/${id}`, { method: "DELETE", credentials: "same-origin" });
    return res.ok;
  } catch {
    return false;
  }
}
