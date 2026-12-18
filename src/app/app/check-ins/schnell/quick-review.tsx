"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Flag, Keyboard, Send, Eye } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Textarea } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { quickCheckinAction } from "../actions";

const KEY = "cw-quick-replies";
const MAX = 9;

function loadReplies(defaults: string[]): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(v) && v.every((x) => typeof x === "string")) return v.slice(0, MAX);
  } catch { /* ignorieren */ }
  return defaults;
}

export function QuickReview({ id, clientId, firstName, prevId, nextId, position, total, needsFollowup, children }: {
  id: string; clientId: string; firstName: string; prevId: string | null; nextId: string | null; position: number; total: number; needsFollowup: boolean; children: ReactNode;
}) {
  const { t } = useT();
  const router = useRouter();
  const box = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [followup, setFollowup] = useState(needsFollowup);
  const [replies, setReplies] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [help, setHelp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const defaults = [1, 2, 3, 4].map((n) => t(`coachExtra.quick.defaults.r${n}` as MessageKey));

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- einmaliges Laden aus localStorage nach dem Mounten
    setReplies(loadReplies(defaults));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback((target: string | null) => router.push(target ? `/app/check-ins/schnell?id=${target}` : "/app/check-ins/schnell"), [router]);
  const insert = useCallback((n: number) => {
    const r = replies[n];
    if (!r) return;
    const text = r.replaceAll("{name}", firstName);
    setBody((b) => (b.trim() ? `${b.trimEnd()}\n\n${text}` : text));
    box.current?.focus();
  }, [replies, firstName]);
  const submit = useCallback((status: "reviewed" | "completed") => start(async () => {
    setError(null);
    const r = await quickCheckinAction({ id, body: status === "completed" ? body : "", status, followup: followup !== needsFollowup ? followup : undefined });
    if (!r.ok) { setError(r.error); return; }
    // Der erledigte Check-in fällt aus der Liste, also zum nächsten (oder vorherigen) springen
    go(nextId ?? prevId);
    router.refresh();
  }), [id, body, followup, needsFollowup, nextId, prevId, go, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.closest("textarea, input, select, [contenteditable=true]") !== null);
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); if (!pending) submit("completed"); return; }
      if (typing) { if (e.key === "Escape") (e.target as HTMLElement).blur(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || pending) return;
      const k = e.key.toLowerCase();
      if (k === "j" || e.key === "ArrowRight") { if (nextId) { e.preventDefault(); go(nextId); } }
      else if (k === "k" || e.key === "ArrowLeft") { if (prevId) { e.preventDefault(); go(prevId); } }
      else if (k === "r") { e.preventDefault(); submit("reviewed"); }
      else if (k === "e") { e.preventDefault(); box.current?.focus(); }
      else if (k === "f") { e.preventDefault(); setFollowup((f) => !f); }
      else if (k === "o") { e.preventDefault(); router.push(`/app/check-ins/${id}`); }
      else if (k === "p") { e.preventDefault(); router.push(`/app/kunden/${clientId}`); }
      else if (e.key === "?") { e.preventDefault(); setHelp((h) => !h); }
      else if (/^[1-9]$/.test(e.key)) { e.preventDefault(); insert(Number(e.key) - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nextId, prevId, id, clientId, pending, submit, insert, go, router]);

  const saveReplies = () => {
    const list = draft.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, MAX).map((l) => l.slice(0, 500));
    setReplies(list);
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* privater Modus */ }
    setEditing(false);
  };

  const keys: [string, string][] = [["J / →", "next"], ["K / ←", "prev"], ["1–9", "snippet"], ["E", "write"], ["Strg + Enter", "send"], ["R", "seen"], ["F", "followup"], ["O", "full"], ["P", "profile"], ["?", "help"]];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-fg-2" data-testid="quick-position">{t("coachExtra.quick.position", { n: position, total })}</p>
        <span className="flex items-center gap-2">
          <Button size="sm" variant="secondary" disabled={!prevId} onClick={() => go(prevId)} aria-label={t("coachExtra.quick.keys.prev")}><ChevronLeft className="size-4" aria-hidden /></Button>
          <Button size="sm" variant="secondary" disabled={!nextId} onClick={() => go(nextId)} aria-label={t("coachExtra.quick.keys.next")}><ChevronRight className="size-4" aria-hidden /></Button>
          <Button size="sm" variant="ghost" onClick={() => setHelp((h) => !h)} aria-expanded={help}><Keyboard className="size-4" aria-hidden />{t("coachExtra.quick.shortcuts")}</Button>
        </span>
      </div>
      {help && (
        <ul className="grid gap-x-6 gap-y-1 rounded-lg border border-line bg-surface p-3 text-sm sm:grid-cols-2" data-testid="quick-help">
          {keys.map(([k, label]) => (
            <li key={label} className="flex items-center gap-2"><kbd className="min-w-14 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-center text-xs">{k}</kbd>{t(`coachExtra.quick.keys.${label}` as MessageKey)}</li>
          ))}
        </ul>
      )}
      <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
        <div>{children}</div>
        <Card data-testid="quick-reply">
          <CardHeader title={t("coachExtra.quick.reply")} />
          <CardBody className="space-y-3">
            <ol className="space-y-1.5">
              {replies.map((r, i) => (
                <li key={i}>
                  <button type="button" onClick={() => insert(i)} className="flex min-h-10 w-full items-start gap-2 rounded-lg border border-line px-2.5 py-1.5 text-left text-sm hover:border-gold">
                    <kbd className="mt-0.5 rounded border border-line bg-surface-2 px-1.5 text-xs">{i + 1}</kbd>
                    <span className="line-clamp-2 min-w-0 flex-1 text-fg-2">{r.replaceAll("{name}", firstName)}</span>
                  </button>
                </li>
              ))}
            </ol>
            {editing ? (
              <div className="space-y-2">
                <label className="block text-xs text-fg-3" htmlFor="quick-snippets">{t("coachExtra.quick.editHint")}</label>
                <Textarea id="quick-snippets" rows={6} value={draft} onChange={(e) => setDraft(e.target.value)} />
                <div className="flex gap-2">
                  <Button size="sm" onClick={saveReplies}>{t("common.save")}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>{t("common.cancel")}</Button>
                </div>
              </div>
            ) : (
              <button type="button" className="text-xs text-gold underline underline-offset-2" onClick={() => { setDraft(replies.join("\n")); setEditing(true); }}>{t("coachExtra.quick.editSnippets")}</button>
            )}
            <label className="sr-only" htmlFor="quick-body">{t("coachExtra.quick.reply")}</label>
            <Textarea id="quick-body" ref={box} rows={6} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("coachExtra.quick.placeholder", { name: firstName })} data-testid="quick-body" />
            <button type="button" onClick={() => setFollowup((f) => !f)} aria-pressed={followup}
              className={cn("inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm", followup ? "border-warning text-warning" : "border-line text-fg-3")}>
              <Flag className="size-3.5" aria-hidden />{t("checkins.followup")}
            </button>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => submit("completed")} loading={pending} data-testid="quick-send"><Send className="size-4" aria-hidden />{body.trim() ? t("coachExtra.quick.send") : t("coachExtra.quick.complete")}</Button>
              <Button variant="secondary" onClick={() => submit("reviewed")} disabled={pending}><Eye className="size-4" aria-hidden />{t("coachExtra.quick.seen")}</Button>
            </div>
            {error && <p className="text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
