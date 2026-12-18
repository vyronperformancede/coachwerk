"use client";

import { useState, useTransition } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { removeMachineSettingAction, saveMachineSettingAction } from "@/server/gym-tools-actions";

export interface MachineSetting { id: string; gym: string; settings: string }

/** Geräte-Gedächtnis direkt an der Übung: gemerkte Einstellungen anzeigen, ändern, neu merken. */
export function MachineSettingRow({ exerciseId, items: initial }: { exerciseId: string; items: MachineSetting[] }) {
  const { t } = useT();
  const [items, setItems] = useState(initial);
  const [editing, setEditing] = useState<MachineSetting | "new" | null>(null);
  const [gym, setGym] = useState("");
  const [settings, setSettings] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const open = (m: MachineSetting | "new") => {
    setEditing(m);
    setGym(m === "new" ? (items[0]?.gym ?? "") : m.gym);
    setSettings(m === "new" ? "" : m.settings);
    setErr(null);
  };
  const save = () => start(async () => {
    const r = await saveMachineSettingAction({ exerciseId, gym, settings });
    if (!r.ok) { setErr(r.error); return; }
    const g = gym.trim(); const s = settings.trim();
    setItems((list) => {
      const rest = list.filter((x) => x.gym !== g && (editing === "new" || x.id !== editing?.id));
      return [...rest, { id: editing !== "new" && editing ? editing.id : crypto.randomUUID(), gym: g, settings: s }];
    });
    setEditing(null);
  });
  const remove = (m: MachineSetting) => start(async () => {
    const r = await removeMachineSettingAction(m.id);
    if (r.ok) setItems((list) => list.filter((x) => x.id !== m.id));
    setEditing(null);
  });

  return (
    <div className="mt-2 space-y-1.5" data-testid="machine-settings">
      {items.map((m) => (
        <button key={m.id} type="button" onClick={() => open(m)}
          className="flex w-full items-start gap-1.5 rounded-lg border border-line bg-bg-2 px-2 py-1.5 text-left text-xs text-fg-2 hover:border-gold/60">
          <SlidersHorizontal className="mt-0.5 size-3.5 shrink-0 text-gold" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]"><span className="font-medium text-fg">{m.settings}</span>{m.gym && <span className="text-fg-3"> · {m.gym}</span>}</span>
        </button>
      ))}
      {editing ? (
        <div className="space-y-2 rounded-lg border border-gold/40 p-2">
          <label className="block space-y-1 text-xs">
            <span className="text-fg-2">{t("gymTools.machine.settings")}</span>
            <Input value={settings} maxLength={200} autoFocus data-testid="machine-input" placeholder={t("gymTools.machine.settingsPlaceholder")} onChange={(e) => setSettings(e.target.value)} />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-fg-2">{t("gymTools.machine.gym")}</span>
            <Input value={gym} maxLength={40} placeholder={t("gymTools.machine.gymPlaceholder")} onChange={(e) => setGym(e.target.value)} />
          </label>
          {err && <p className="text-xs text-danger">{t(err as MessageKey)}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            {editing !== "new" && <Button size="sm" variant="ghost" disabled={pending} onClick={() => remove(editing)}>{t("gymTools.machine.remove")}</Button>}
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => setEditing(null)}>{t("common.cancel")}</Button>
            <Button size="sm" data-testid="machine-save" disabled={pending || !settings.trim()} onClick={save}>{t("gymTools.machine.save")}</Button>
          </div>
        </div>
      ) : (
        <button type="button" data-testid="machine-add" onClick={() => open("new")} className="flex items-center gap-1 text-xs text-fg-3 hover:text-gold">
          <SlidersHorizontal className="size-3.5" aria-hidden />{t("gymTools.machine.add")}
        </button>
      )}
    </div>
  );
}
