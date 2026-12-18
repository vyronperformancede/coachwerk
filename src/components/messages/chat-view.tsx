"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { FileText, Link2, Mic, MoreHorizontal, Paperclip, Pencil, Reply, SendHorizontal, Sparkles, Square, Trash2, X, Zap } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { createClient } from "@/lib/supabase/client";
import { uploadFile, type UploadScope } from "@/lib/files/upload-client";
import { deleteMessageAction, editMessageAction, markReadAction, sendMessageAction, type SendInput } from "@/server/messaging-actions";
import { intlTag } from "@/i18n/config";
import { ChatReplyPanel } from "@/components/messages/chat-reply-panel";

type LinkType = "workout_program" | "nutrition_plan" | "checkin";
type Kind = "text" | "voice" | "image" | "video" | "file" | "system";

export interface ViewMessage {
  id: string;
  senderId: string | null;
  kind: Kind;
  body: string | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  systemKey: string | null;
  file: { id: string; mime: string; width: number | null; height: number | null } | null;
  replyTo: { id: string; senderId: string | null; body: string | null; kind: Kind; deleted: boolean } | null;
  link: { type: LinkType; id: string; label: string | null } | null;
}

export interface ChatViewProps {
  conversationId: string;
  kind: "direct" | "group" | "announcement";
  me: string;
  names: Record<string, string>;
  messages: ViewMessage[];
  olderHref: string | null;
  canPost: boolean;
  archived: boolean;
  canModerate: boolean;
  readReceipts: boolean;
  readStates: Record<string, string>;
  linkOptions: { type: LinkType; id: string; label: string }[];
  snippets: { id: string; title: string; body: string }[];
  area: "app" | "kunde";
  tz: string;
  /** KI-Antwortvorschläge (nur Coach-Bereich, Direktchat mit Kunde); null = ausgeblendet. */
  aiReply?: "ready" | "no_consent" | null;
}

interface Pending { input: SendInput; createdAt: string; status: "sending" | "failed"; preview: string }

const EDIT_WINDOW_MS = 24 * 3600_000;

function linkHref(area: "app" | "kunde", type: LinkType, id: string) {
  if (area === "app") return type === "workout_program" ? `/app/training/${id}` : type === "nutrition_plan" ? `/app/ernaehrung/${id}` : `/app/check-ins/${id}`;
  return type === "workout_program" ? "/kunde/training" : type === "nutrition_plan" ? "/kunde/ernaehrung" : `/kunde/check-ins/${id}`;
}

function scopeFor(file: File): UploadScope | null {
  if (file.type.startsWith("image/")) return "message_image";
  if (file.type.startsWith("video/")) return "message_video";
  if (file.type.startsWith("audio/")) return "message_audio";
  if (file.type === "application/pdf") return "message_file";
  return null;
}
const kindForScope: Record<UploadScope, Exclude<Kind, "text" | "system">> = {
  message_image: "image", message_video: "video", message_audio: "voice", message_file: "file",
  progress_photo: "image", meal_photo: "image", checkin_image: "image", checkin_file: "file", checkin_feedback_audio: "voice", checkin_feedback_video: "video", library_file: "file", client_avatar: "image", own_avatar: "image",
};

export function ChatView(props: ChatViewProps) {
  const { t, locale } = useT();
  const router = useRouter();
  const tag = useMemo(() => intlTag(locale), [locale]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [replyTo, setReplyTo] = useState<ViewMessage | null>(null);
  const [editing, setEditing] = useState<ViewMessage | null>(null);
  const [error, setError] = useState<string>();
  const listRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(id); }, []);

  // Bestätigte Nachrichten aus der ausstehenden Liste entfernen
  const knownIds = useMemo(() => new Set(props.messages.map((m) => m.id)), [props.messages]);
  const visiblePending = pending.filter((p) => !knownIds.has(p.input.id));

  // Lesestand setzen, sobald neue Nachrichten sichtbar sind
  const lastId = props.messages.at(-1)?.id;
  const firstMark = useRef(true);
  useEffect(() => {
    if (document.visibilityState !== "visible") return;
    void markReadAction(props.conversationId).then(() => {
      if (firstMark.current) { firstMark.current = false; router.refresh(); }
    });
  }, [lastId, props.conversationId, router]);

  // Echtzeit (Supabase Realtime, RLS-geschützt) mit Polling als Rückfallebene
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => router.refresh(), 150); };
    const supabase = createClient();
    const channel = supabase
      .channel(`conversation:${props.conversationId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `conversation_id=eq.${props.conversationId}` }, refresh)
      .subscribe();
    const poll = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 20_000);
    const onVisible = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [props.conversationId, router]);

  // Ans Ende scrollen bei neuen Nachrichten
  const count = props.messages.length + visiblePending.length;
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count]);

  const send = useCallback(async (input: SendInput, preview: string) => {
    setError(undefined);
    setPending((p) => [...p.filter((x) => x.input.id !== input.id), { input, preview, createdAt: new Date().toISOString(), status: "sending" }]);
    const res = await sendMessageAction(input);
    if (!res.ok) {
      setPending((p) => p.map((x) => (x.input.id === input.id ? { ...x, status: "failed" } : x)));
      setError(res.error);
      return false;
    }
    router.refresh();
    return true;
  }, [router]);

  const nameOf = (id: string | null) => (id === props.me ? t("messages.you") : (id && props.names[id]) || t("messages.formerMember"));
  const othersRead = (iso: string) =>
    props.readReceipts && Object.entries(props.readStates).some(([uid, at]) => uid !== props.me && at >= iso);
  const lastOwn = [...props.messages].reverse().find((m) => m.senderId === props.me && !m.deletedAt);

  const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: props.tz }).format(new Date(iso));
  const dayLabel = (iso: string) => new Intl.DateTimeFormat(tag, { dateStyle: "full", timeZone: props.tz }).format(new Date(iso));
  const time = (iso: string) => new Intl.DateTimeFormat(tag, { timeStyle: "short", timeZone: props.tz }).format(new Date(iso));

  const days = props.messages.map((m) => dayKey(m.createdAt));
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5" role="log" aria-live="polite" aria-label={t("messages.title")}>
        {props.olderHref && (
          <div className="flex justify-center pb-2">
            <Link href={props.olderHref} className="text-sm text-gold hover:underline">{t("messages.olderMessages")}</Link>
          </div>
        )}
        {props.messages.map((m, i) => {
          const sep = i === 0 || days[i] !== days[i - 1] ? <DaySeparator label={dayLabel(m.createdAt)} /> : null;
          return (
            <div key={m.id} id={`msg-${m.id}`} className="space-y-2">
              {sep}
              <MessageBubble
                m={m} mine={m.senderId === props.me} showName={props.kind !== "direct"} name={nameOf(m.senderId)}
                replyName={m.replyTo ? nameOf(m.replyTo.senderId) : ""} time={time(m.createdAt)} area={props.area}
                canEdit={m.senderId === props.me && m.kind === "text" && !m.deletedAt && now - new Date(m.createdAt).getTime() < EDIT_WINDOW_MS && props.canPost}
                canDelete={!m.deletedAt && m.kind !== "system" && ((m.senderId === props.me && now - new Date(m.createdAt).getTime() < EDIT_WINDOW_MS) || props.canModerate)}
                canReply={props.canPost && !m.deletedAt && m.kind !== "system"}
                read={m.id === lastOwn?.id && othersRead(m.createdAt)}
                onReply={() => { setEditing(null); setReplyTo(m); }}
                onEdit={() => { setReplyTo(null); setEditing(m); }}
                onDeleted={() => router.refresh()}
                onError={setError}
              />
            </div>
          );
        })}
        {visiblePending.map((p) => (
          <div key={p.input.id} className="flex justify-end">
            <div className="max-w-[85%] rounded-2xl rounded-br-md border border-gold/30 bg-gold/10 px-3 py-2 text-sm opacity-80 sm:max-w-[70%]">
              <p className="whitespace-pre-wrap break-words">{p.preview}</p>
              <p className="mt-1 text-right text-xs text-fg-3">
                {p.status === "sending" ? t("messages.sending") : (
                  <span className="text-danger">
                    {t("messages.failed")} ·{" "}
                    <button type="button" className="underline" onClick={() => void send(p.input, p.preview)}>{t("messages.retry")}</button>
                  </span>
                )}
              </p>
            </div>
          </div>
        ))}
      </div>

      {error && <p role="alert" className="border-t border-line px-4 py-2 text-sm text-danger">{t(error as MessageKey)}</p>}

      {props.archived ? (
        <p className="border-t border-line px-4 py-4 text-center text-sm text-fg-2">{t("messages.composer.archivedNote")}</p>
      ) : !props.canPost ? (
        <p className="border-t border-line px-4 py-4 text-center text-sm text-fg-2">{t("messages.composer.readOnly")}</p>
      ) : (
        <Composer
          key={editing?.id ?? "new"}
          conversationId={props.conversationId}
          replyTo={replyTo} replyName={replyTo ? nameOf(replyTo.senderId) : ""}
          editing={editing}
          linkOptions={props.linkOptions}
          snippets={props.snippets}
          aiReply={props.aiReply ?? null}
          onCancel={() => { setReplyTo(null); setEditing(null); }}
          onSend={async (input, preview) => { setReplyTo(null); return send(input, preview); }}
          onEdited={() => { setEditing(null); router.refresh(); }}
          onError={setError}
        />
      )}
    </div>
  );
}

function DaySeparator({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 py-2" role="separator">
      <span className="h-px flex-1 bg-line" />
      <span className="text-xs text-fg-3">{label}</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

function MessageBubble({
  m, mine, showName, name, replyName, time, area, canEdit, canDelete, canReply, read, onReply, onEdit, onDeleted, onError,
}: {
  m: ViewMessage; mine: boolean; showName: boolean; name: string; replyName: string; time: string; area: "app" | "kunde";
  canEdit: boolean; canDelete: boolean; canReply: boolean; read: boolean;
  onReply: () => void; onEdit: () => void; onDeleted: () => void; onError: (e: string) => void;
}) {
  const { t } = useT();
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, start] = useTransition();

  if (m.kind === "system") {
    return (
      <div className="flex justify-center">
        <div className="max-w-[90%] rounded-xl border border-line bg-bg-2 px-3 py-2 text-center text-sm text-fg-2">
          <p className="text-xs uppercase tracking-wider text-fg-3">{t("messages.systemLabel")}</p>
          <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p>
        </div>
      </div>
    );
  }

  const hasActions = canReply || canEdit || canDelete;
  return (
    <div className={cn("group flex items-end gap-1", mine ? "justify-end" : "justify-start")}>
      {mine && hasActions && <ActionButton open={menu} onToggle={() => { setMenu((v) => !v); setConfirm(false); }} />}
      <div className={cn(
        "relative max-w-[85%] rounded-2xl px-3 py-2 text-sm sm:max-w-[70%]",
        mine ? "rounded-br-md border border-gold/30 bg-gold/10" : "rounded-bl-md border border-line bg-surface",
      )}>
        {showName && !mine && <p className="mb-0.5 text-xs font-medium text-gold">{name}</p>}
        {m.replyTo && (
          <a href={`#msg-${m.replyTo.id}`} className="mb-1.5 block rounded-lg border-l-2 border-gold/60 bg-bg-2/70 px-2 py-1 text-xs text-fg-2">
            <span className="block font-medium text-fg">{replyName}</span>
            <span className="line-clamp-2 break-words">
              {m.replyTo.deleted ? t("messages.preview.deleted") : m.replyTo.kind === "text" ? m.replyTo.body : t(`messages.preview.${m.replyTo.kind}` as MessageKey)}
            </span>
          </a>
        )}
        {m.deletedAt ? (
          <p className="italic text-fg-3">{t("messages.deletedMessage")}</p>
        ) : (
          <>
            {m.kind !== "text" && <Attachment m={m} />}
            {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
            {m.link && (
              <Link href={linkHref(area, m.link.type, m.link.id)} className="mt-1.5 flex items-center gap-2 rounded-lg border border-line bg-bg-2 px-2 py-1.5 text-xs hover:border-gold/60">
                <Link2 className="size-3.5 text-gold" aria-hidden />
                <span className="font-medium">{t(`messages.links.${m.link.type}` as MessageKey)}</span>
                <span className="truncate text-fg-2">{m.link.label ?? t("messages.links.unavailable")}</span>
              </Link>
            )}
          </>
        )}
        <p className="mt-1 flex justify-end gap-1.5 text-[11px] text-fg-3">
          {m.editedAt && !m.deletedAt && <span>{t("messages.edited")}</span>}
          <time dateTime={m.createdAt}>{time}</time>
          {read && <span className="text-gold">· {t("messages.read")}</span>}
        </p>
        {menu && (
          <div className={cn("absolute z-10 mt-1 w-44 rounded-lg border border-line bg-bg-2 p-1 shadow-lg", mine ? "right-0" : "left-0")} role="menu">
            {canReply && <MenuItem icon={<Reply className="size-4" aria-hidden />} label={t("messages.reply")} onClick={() => { setMenu(false); onReply(); }} />}
            {canEdit && <MenuItem icon={<Pencil className="size-4" aria-hidden />} label={t("messages.edit")} onClick={() => { setMenu(false); onEdit(); }} />}
            {canDelete && (confirm ? (
              <MenuItem danger icon={<Trash2 className="size-4" aria-hidden />} label={busy ? "…" : t("messages.deleteConfirm")} onClick={() => start(async () => {
                const res = await deleteMessageAction(m.id);
                setMenu(false);
                if (!res.ok) onError(res.error); else onDeleted();
              })} />
            ) : (
              <MenuItem danger icon={<Trash2 className="size-4" aria-hidden />} label={t("messages.delete")} onClick={() => setConfirm(true)} />
            ))}
          </div>
        )}
      </div>
      {!mine && hasActions && <ActionButton open={menu} onToggle={() => { setMenu((v) => !v); setConfirm(false); }} />}
    </div>
  );
}

function ActionButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { t } = useT();
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} aria-haspopup="menu"
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-fg-3 opacity-100 hover:bg-surface hover:text-fg focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 aria-expanded:opacity-100">
      <MoreHorizontal className="size-4" aria-hidden />
      <span className="sr-only">{t("messages.messageActions")}</span>
    </button>
  );
}

function MenuItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" role="menuitem" onClick={onClick}
      className={cn("flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-surface", danger ? "text-danger" : "text-fg")}>
      {icon}{label}
    </button>
  );
}

function Attachment({ m }: { m: ViewMessage }) {
  const { t } = useT();
  if (!m.file) return <p className="italic text-fg-3">{t("messages.attachment.removed")}</p>;
  const src = `/api/files/${m.file.id}`;
  if (m.kind === "image") {
    return (
      <a href={src} target="_blank" rel="noopener" className="mb-1 block">
        {/* eslint-disable-next-line @next/next/no-img-element -- private Signed-URL-Weiterleitung, kein Next-Image-Loader */}
        <img src={src} alt={t("messages.attachment.image")} loading="lazy" width={m.file.width ?? undefined} height={m.file.height ?? undefined}
          className="max-h-72 w-auto rounded-lg object-contain" />
      </a>
    );
  }
  if (m.kind === "voice") return <audio controls preload="none" src={src} className="mb-1 w-64 max-w-full" />;
  if (m.kind === "video") return <video controls preload="metadata" src={src} className="mb-1 max-h-72 w-full rounded-lg" />;
  return (
    <a href={src} target="_blank" rel="noopener" className="mb-1 flex items-center gap-2 rounded-lg border border-line bg-bg-2 px-2 py-2 hover:border-gold/60">
      <FileText className="size-4 text-gold" aria-hidden />
      <span>{t("messages.attachment.open")}</span>
    </a>
  );
}

// ---------------------------------------------------------------------------
// Eingabe
// ---------------------------------------------------------------------------

function Composer({
  conversationId, replyTo, replyName, editing, linkOptions, snippets, aiReply, onCancel, onSend, onEdited, onError,
}: {
  conversationId: string; replyTo: ViewMessage | null; replyName: string; editing: ViewMessage | null;
  linkOptions: ChatViewProps["linkOptions"]; snippets: ChatViewProps["snippets"]; aiReply: "ready" | "no_consent" | null;
  onCancel: () => void; onSend: (input: SendInput, preview: string) => Promise<boolean>; onEdited: () => void; onError: (e: string) => void;
}) {
  const { t } = useT();
  const [text, setText] = useState(editing?.body ?? "");
  const [link, setLink] = useState<ChatViewProps["linkOptions"][number] | null>(null);
  const [panel, setPanel] = useState<"none" | "link" | "snippets" | "ai">("none");
  const [uploading, setUploading] = useState(false);
  const [busy, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { area.current?.focus(); }, [replyTo, editing]);

  const submit = () => {
    const body = text.trim();
    if (!body && !editing) return;
    if (editing) {
      if (!body) return;
      start(async () => {
        const res = await editMessageAction(editing.id, body);
        if (!res.ok) onError(res.error); else onEdited();
      });
      return;
    }
    const input: SendInput = {
      id: crypto.randomUUID(), conversationId, kind: "text", body, fileId: null,
      replyToId: replyTo?.id ?? null, link: link ? { type: link.type, id: link.id } : null,
    };
    setText("");
    setLink(null);
    void onSend(input, body);
  };

  const sendFile = async (blob: Blob, scope: UploadScope, filename: string) => {
    setUploading(true);
    const up = await uploadFile(blob, scope, conversationId, filename);
    setUploading(false);
    if ("error" in up) { onError(up.error); return; }
    const body = text.trim();
    setText("");
    setLink(null);
    await onSend({
      id: crypto.randomUUID(), conversationId, kind: kindForScope[scope], body, fileId: up.id,
      replyToId: replyTo?.id ?? null, link: link ? { type: link.type, id: link.id } : null,
    }, body || t(`messages.preview.${kindForScope[scope]}` as MessageKey));
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
    if (e.key === "Escape" && (replyTo || editing)) onCancel();
  };

  return (
    <div className="border-t border-line bg-bg-2/60 px-3 py-3 sm:px-5">
      {(replyTo || editing) && (
        <div className="mb-2 flex items-start gap-2 rounded-lg border-l-2 border-gold bg-surface px-3 py-2 text-xs">
          <div className="min-w-0 flex-1">
            <p className="font-medium text-fg">{editing ? t("messages.editing") : t("messages.replyingTo", { name: replyName })}</p>
            {replyTo && <p className="truncate text-fg-2">{replyTo.kind === "text" ? replyTo.body : t(`messages.preview.${replyTo.kind}` as MessageKey)}</p>}
          </div>
          <button type="button" onClick={onCancel} className="flex size-8 items-center justify-center rounded text-fg-2 hover:text-fg">
            <X className="size-4" aria-hidden /><span className="sr-only">{t("messages.cancel")}</span>
          </button>
        </div>
      )}
      {link && (
        <div className="mb-2 flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 px-2 py-1 text-gold">
            <Link2 className="size-3.5" aria-hidden />{t(`messages.links.${link.type}` as MessageKey)}: {link.label}
          </span>
          <button type="button" onClick={() => setLink(null)} className="text-fg-2 underline">{t("messages.composer.removeLink")}</button>
        </div>
      )}
      {panel === "link" && (
        <PickList empty={t("messages.composer.noLinks")} onClose={() => setPanel("none")}
          items={linkOptions.map((o) => ({ key: `${o.type}:${o.id}`, label: `${t(`messages.links.${o.type}` as MessageKey)}: ${o.label}`, onPick: () => { setLink(o); setPanel("none"); } }))} />
      )}
      {panel === "snippets" && (
        <PickList empty={t("messages.composer.noSnippets")} onClose={() => setPanel("none")}
          items={snippets.map((s) => ({ key: s.id, label: s.title, hint: s.body, onPick: () => { setText((v) => (v ? `${v}\n${s.body}` : s.body)); setPanel("none"); area.current?.focus(); } }))} />
      )}

      {panel === "ai" && aiReply && (
        <ChatReplyPanel conversationId={conversationId} state={aiReply} onClose={() => setPanel("none")}
          onPick={(body) => { setText(body); setPanel("none"); area.current?.focus(); }} />
      )}

      <div className="flex items-end gap-2">
        {!editing && (
          <div className="flex shrink-0 items-center">
            <input ref={fileInput} type="file" className="sr-only" id={`attach-${conversationId}`}
              accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4,video/webm,video/quicktime"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                const scope = scopeFor(f);
                if (!scope) { onError("files.errorType"); return; }
                void sendFile(f, scope, f.name);
              }} />
            <IconButton label={t("messages.composer.attach")} onClick={() => fileInput.current?.click()} disabled={uploading}><Paperclip className="size-[18px]" aria-hidden /></IconButton>
            <IconButton label={t("messages.composer.link")} onClick={() => setPanel((p) => (p === "link" ? "none" : "link"))}><Link2 className="size-[18px]" aria-hidden /></IconButton>
            {snippets.length > 0 && (
              <IconButton label={t("messages.composer.snippets")} onClick={() => setPanel((p) => (p === "snippets" ? "none" : "snippets"))}><Zap className="size-[18px]" aria-hidden /></IconButton>
            )}
            {aiReply && (
              <IconButton label={t("chatReply.button")} onClick={() => setPanel((p) => (p === "ai" ? "none" : "ai"))} testId="chat-reply-button">
                <Sparkles className="size-[18px] text-gold" aria-hidden />
              </IconButton>
            )}
          </div>
        )}
        <label htmlFor={`composer-${conversationId}`} className="sr-only">{t("messages.composer.label")}</label>
        <textarea
          ref={area} id={`composer-${conversationId}`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey}
          rows={Math.min(6, Math.max(1, text.split("\n").length))} maxLength={8000} placeholder={t("messages.composer.placeholder")}
          aria-describedby={`composer-hint-${conversationId}`}
          className="min-h-11 flex-1 resize-none rounded-xl border border-line bg-bg-2 px-3 py-2.5 text-sm text-fg placeholder:text-fg-3 focus:border-gold focus:outline-none"
        />
        {!editing && !text.trim() ? (
          <VoiceRecorder disabled={uploading} onRecorded={(blob) => void sendFile(blob, "message_audio", "voice.webm")} onError={onError} />
        ) : (
          <Button onClick={submit} loading={busy} className="size-11 shrink-0 rounded-xl px-0" aria-label={editing ? t("messages.save") : t("messages.composer.send")}>
            <SendHorizontal className="size-[18px]" aria-hidden />
          </Button>
        )}
      </div>
      <p id={`composer-hint-${conversationId}`} className="mt-1 hidden text-[11px] text-fg-3 sm:block">
        {uploading ? t("messages.composer.uploading") : t("messages.composer.enterHint")}
      </p>
      {uploading && <p role="status" className="mt-1 text-xs text-fg-2 sm:hidden">{t("messages.composer.uploading")}</p>}
    </div>
  );
}

function IconButton({ label, onClick, children, disabled, testId }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; testId?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={label} data-testid={testId}
      className="flex size-11 items-center justify-center rounded-lg text-fg-2 hover:bg-surface hover:text-fg disabled:opacity-50">
      {children}<span className="sr-only">{label}</span>
    </button>
  );
}

function PickList({ items, empty, onClose }: { items: { key: string; label: string; hint?: string; onPick: () => void }[]; empty: string; onClose: () => void }) {
  const { t } = useT();
  return (
    <div className="mb-2 max-h-56 overflow-y-auto rounded-lg border border-line bg-bg-2 p-1">
      {items.length === 0 ? <p className="px-2 py-2 text-sm text-fg-2">{empty}</p> : (
        <ul>
          {items.map((i) => (
            <li key={i.key}>
              <button type="button" onClick={i.onPick} className="flex min-h-10 w-full flex-col items-start rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface">
                <span className="text-fg">{i.label}</span>
                {i.hint && <span className="line-clamp-1 text-xs text-fg-3">{i.hint}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-end px-1 pt-1"><button type="button" onClick={onClose} className="text-xs text-fg-2 underline">{t("messages.cancel")}</button></div>
    </div>
  );
}

function VoiceRecorder({ onRecorded, onError, disabled }: { onRecorded: (b: Blob) => void; onError: (e: string) => void; disabled?: boolean }) {
  const { t } = useT();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((tr) => tr.stop()), []);

  const startRec = async () => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) { onError("messages.composer.noRecorder"); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      cancelled.current = false;
      rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (!cancelled.current && chunks.current.length) onRecorded(new Blob(chunks.current, { type: rec.mimeType || "audio/webm" }));
      };
      rec.start();
      recorder.current = rec;
      setSeconds(0);
      setRecording(true);
    } catch {
      onError("messages.composer.micDenied");
    }
  };
  const stop = (cancel: boolean) => { cancelled.current = cancel; recorder.current?.stop(); setRecording(false); };

  if (recording) {
    return (
      <div className="flex shrink-0 items-center gap-1">
        <span role="status" className="px-1 text-xs text-danger">{t("messages.composer.recording", { seconds })}</span>
        <IconButton label={t("messages.composer.discard")} onClick={() => stop(true)}><X className="size-[18px]" aria-hidden /></IconButton>
        <Button onClick={() => stop(false)} className="size-11 shrink-0 rounded-xl px-0" aria-label={t("messages.composer.sendVoice")}>
          <Square className="size-4" aria-hidden />
        </Button>
      </div>
    );
  }
  return (
    <Button variant="secondary" onClick={startRec} disabled={disabled} className="size-11 shrink-0 rounded-xl px-0" aria-label={t("messages.composer.voice")}>
      <Mic className="size-[18px]" aria-hidden />
    </Button>
  );
}
