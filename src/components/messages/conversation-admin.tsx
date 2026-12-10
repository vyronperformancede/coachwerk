"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff, LogOut } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Input } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { addMembersAction, removeMemberAction, setMutedAction, updateConversationAction } from "@/server/messaging-actions";

interface Member { userId: string; displayName: string; role: "member" | "admin"; clientId: string | null }

/** Stummschalten / Gruppe verlassen – für alle Mitglieder. */
export function ConversationPersonalControls({ conversationId, muted, canLeave, me, leaveHref }: {
  conversationId: string; muted: boolean; canLeave: boolean; me: string; leaveHref: string;
}) {
  const { t } = useT();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {error && <p role="alert" className="w-full text-sm text-danger">{t(error as MessageKey)}</p>}
      <Button variant="ghost" size="sm" loading={busy} onClick={() => start(async () => {
        const res = await setMutedAction(conversationId, !muted);
        if (!res.ok) setError(res.error); else router.refresh();
      })}>
        {muted ? <Bell className="size-4" aria-hidden /> : <BellOff className="size-4" aria-hidden />}
        {muted ? t("messages.group.unmute") : t("messages.group.mute")}
      </Button>
      {canLeave && (
        <Button variant="ghost" size="sm" loading={busy} onClick={() => start(async () => {
          const res = await removeMemberAction(conversationId, me);
          if (!res.ok) setError(res.error); else router.push(leaveHref);
        })}>
          <LogOut className="size-4" aria-hidden />{t("messages.group.leave")}
        </Button>
      )}
    </div>
  );
}

/** Verwaltung einer Gruppe/Ankündigung (Admins der Unterhaltung). */
export function ConversationAdmin({ conversationId, kind, title, archived, readReceipts, members, me, candidates }: {
  conversationId: string; kind: "direct" | "group" | "announcement"; title: string; archived: boolean; readReceipts: boolean;
  members: Member[]; me: string;
  candidates: { clients: { id: string; name: string }[]; staff: { id: string; name: string }[] };
}) {
  const { t } = useT();
  const router = useRouter();
  const [name, setName] = useState(title);
  const [busy, start] = useTransition();
  const [error, setError] = useState<string>();
  const [addState, addAction, adding] = useActionState(addMembersAction, initialState);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    setError(undefined);
    const res = await fn();
    if (!res.ok) setError(res.error); else router.refresh();
  });
  const memberClientIds = new Set(members.map((m) => m.clientId).filter(Boolean));
  const memberUserIds = new Set(members.map((m) => m.userId));
  const addClients = candidates.clients.filter((c) => !memberClientIds.has(c.id));
  const addStaff = candidates.staff.filter((s) => !memberUserIds.has(s.id));

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
      {kind !== "direct" && (
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => updateConversationAction(conversationId, { title: name })); }}>
          <div className="flex-1 space-y-1.5">
            <label htmlFor={`rename-${conversationId}`} className="block text-sm font-medium">{t("messages.group.rename")}</label>
            <Input id={`rename-${conversationId}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
          </div>
          <Button type="submit" variant="secondary" loading={busy}>{t("messages.save")}</Button>
        </form>
      )}
      <div className="flex flex-wrap gap-4">
        <Checkbox label={t("messages.group.readReceipts")} checked={readReceipts} disabled={busy}
          onChange={(e) => run(() => updateConversationAction(conversationId, { readReceipts: e.target.checked }))} />
        {kind !== "direct" && (
          <Button variant="secondary" size="sm" loading={busy} onClick={() => run(() => updateConversationAction(conversationId, { archived: !archived }))}>
            {archived ? t("messages.group.unarchive") : t("messages.group.archive")}
          </Button>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-medium">{t("messages.group.memberList")}</h3>
        <ul className="divide-y divide-line rounded-lg border border-line">
          {members.map((m) => (
            <li key={m.userId} className="flex min-h-11 items-center gap-2 px-3 py-1.5 text-sm">
              <span className="flex-1 truncate">{m.displayName}{m.userId === me ? ` (${t("messages.you")})` : ""}</span>
              {m.role === "admin" && <span className="text-xs text-gold">{t("messages.group.admin")}</span>}
              {kind !== "direct" && m.userId !== me && (
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => run(() => removeMemberAction(conversationId, m.userId))}>{t("messages.group.remove")}</Button>
              )}
            </li>
          ))}
        </ul>
      </div>

      {kind !== "direct" && (
        <form action={addAction} className="space-y-3">
          <input type="hidden" name="conversationId" value={conversationId} />
          <h3 className="text-sm font-medium">{t("messages.group.addMembers")}</h3>
          <FormError error={addState.error} />
          {addState.ok && addState.message && <p role="status" className="text-sm text-success">{t(addState.message as MessageKey)}</p>}
          {addClients.length + addStaff.length === 0 ? <p className="text-sm text-fg-2">{t("messages.group.allAdded")}</p> : (
            <>
              <div className="grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2">
                {addClients.map((c) => <Checkbox key={c.id} name="clients" value={c.id} label={c.name} />)}
                {addStaff.map((s) => <Checkbox key={s.id} name="staff" value={s.id} label={`${s.name} · ${t("messages.group.staff")}`} />)}
              </div>
              <Button type="submit" variant="secondary" size="sm" loading={adding}>{t("messages.group.add")}</Button>
            </>
          )}
        </form>
      )}
    </div>
  );
}
