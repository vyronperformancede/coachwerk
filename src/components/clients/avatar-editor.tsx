"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Camera, Trash2, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { Avatar } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { uploadFile } from "@/lib/files/upload-client";
import { removeClientAvatarAction } from "@/app/workspace-actions";
import type { MessageKey } from "@/i18n/translate";

/**
 * Profilbild hochladen/ersetzen/entfernen. Bilder werden serverseitig geprüft, quadratisch zugeschnitten (512 px),
 * neu kodiert (ohne EXIF/GPS) und privat gespeichert; sichtbar nur für den Kunden und das Team mit Zugriff auf die Akte.
 * `self`: Kunde ändert sein eigenes Bild (Scope own_avatar), sonst das Team (client_avatar).
 */
export function AvatarEditor({ clientId, name, src, self = false, compact = false }: { clientId: string; name: string; src: string | null; self?: boolean; compact?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});

  const onFile = (f: File) => start(async () => {
    setMsg({});
    const up = await uploadFile(f, self ? "own_avatar" : "client_avatar", self ? undefined : clientId, f.name);
    if (input.current) input.current.value = "";
    if ("error" in up) { setMsg({ error: up.error }); return; }
    setMsg({ ok: "workspace.avatar.saved" });
    router.refresh();
  });
  const remove = () => start(async () => {
    setMsg({});
    const r = await removeClientAvatarAction(clientId);
    if (!r.ok) { setMsg({ error: r.error ?? "errors.generic" }); return; }
    setMsg({ ok: "workspace.avatar.removed" });
    router.refresh();
  });

  const fileInput = (
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} data-testid="avatar-input"
      aria-label={t(src ? "workspace.avatar.change" : "workspace.avatar.upload")} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
  );
  const status = (msg.ok || msg.error) && (
    <p role={msg.error ? "alert" : "status"} className={msg.error ? "text-sm text-danger" : "text-sm text-success"}>{t((msg.error ?? msg.ok) as MessageKey)}</p>
  );

  if (compact) {
    return (
      <div className="relative shrink-0" data-testid="avatar-editor">
        {fileInput}
        <button type="button" onClick={() => input.current?.click()} disabled={pending} className="group relative block rounded-full"
          title={t(src ? "workspace.avatar.change" : "workspace.avatar.upload")}>
          <Avatar name={name} src={src} size={56} />
          <span className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full border border-line bg-surface text-fg-2 group-hover:text-gold" aria-hidden>
            {pending ? <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Camera className="size-3.5" />}
          </span>
          <span className="sr-only">{t(src ? "workspace.avatar.change" : "workspace.avatar.upload")}</span>
        </button>
        {src && (
          <button type="button" onClick={remove} disabled={pending} title={t("workspace.avatar.remove")} data-testid="avatar-remove"
            className="absolute -right-1 -top-1 flex size-6 items-center justify-center rounded-full border border-line bg-surface text-fg-3 hover:text-danger">
            <X className="size-3" aria-hidden /><span className="sr-only">{t("workspace.avatar.remove")}</span>
          </button>
        )}
        {msg.error && <p role="alert" className="absolute left-0 top-full mt-1 w-56 max-w-[70vw] text-xs text-danger">{t(msg.error as MessageKey)}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center" data-testid="avatar-editor">
      {fileInput}
      <Avatar name={name} src={src} size={72} />
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={pending} onClick={() => input.current?.click()}>
            <Camera className="size-4" aria-hidden />{t(src ? "workspace.avatar.change" : "workspace.avatar.upload")}
          </Button>
          {src && <Button variant="ghost" disabled={pending} onClick={remove} data-testid="avatar-remove"><Trash2 className="size-4" aria-hidden />{t("workspace.avatar.remove")}</Button>}
        </div>
        <p className="text-xs text-fg-3">{t(self ? "workspace.avatar.hintSelf" : "workspace.avatar.hintCoach")}</p>
        {status}
      </div>
    </div>
  );
}
