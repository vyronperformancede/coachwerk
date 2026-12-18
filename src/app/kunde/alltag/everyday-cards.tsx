"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Armchair, Type, Wind } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { BREATHING, BREATHING_ROUNDS, SNACKS, snacksFor, type BreathingKey, type SnackKey, type SnackSettings } from "@/lib/everyday/everyday";
import { saveSnackSettingsAction, setLargeViewAction } from "./actions";

// ---------------------------------------------------------------- Atmen
export function BreathingCard() {
  const { t } = useT();
  const [kind, setKind] = useState<BreathingKey>("box");
  const [run, setRun] = useState<{ round: number; step: number; left: number } | null>(null);
  const [done, setDone] = useState(false);
  const pattern = BREATHING[kind];
  const total = BREATHING_ROUNDS[kind];

  useEffect(() => {
    if (!run) return;
    const id = setTimeout(() => {
      setRun((r) => {
        if (!r) return r;
        if (r.left > 1) return { ...r, left: r.left - 1 };
        const step = r.step + 1;
        if (step < pattern.length) return { ...r, step, left: pattern[step].s };
        if (r.round + 1 < total) return { round: r.round + 1, step: 0, left: pattern[0].s };
        setDone(true);
        return null;
      });
    }, 1000);
    return () => clearTimeout(id);
  }, [run, pattern, total]);

  const phase = run ? pattern[run.step].phase : null;
  const scale = phase === "in" || phase === "in2" ? "scale-100" : phase === "out" ? "scale-50" : run && run.step > 0 && pattern[run.step - 1].phase === "out" ? "scale-50" : "scale-100";
  return (
    <Card data-testid="everyday-breathing">
      <CardHeader title={<span className="flex items-center gap-2"><Wind className="size-4 text-gold" aria-hidden />{t("everyday.breathing.title")}</span>} description={t("everyday.breathing.lead")} />
      <CardBody className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-3">
          {(Object.keys(BREATHING) as BreathingKey[]).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} disabled={!!run} onClick={() => { setKind(k); setDone(false); }}
              className={cn("min-h-11 rounded-lg border px-3 py-2 text-left text-sm transition", kind === k ? "border-gold bg-gold/15 font-semibold" : "border-line hover:border-gold/60")}>
              {t(`everyday.breathing.kinds.${k}` as MessageKey)}
            </button>
          ))}
        </div>
        {run && (
          <div className="flex flex-col items-center gap-3 py-2" aria-live="polite">
            <div className="grid size-44 place-items-center">
              <div className={cn("grid size-44 place-items-center rounded-full border-2 border-gold bg-gold/15 transition-transform ease-in-out", scale)}
                style={{ transitionDuration: `${pattern[run.step].s}s` }} data-testid="breath-circle">
                <span className="text-3xl font-semibold tabular-nums text-gold">{run.left}</span>
              </div>
            </div>
            <p className="text-lg font-semibold">{t(`everyday.breathing.phases.${phase}` as MessageKey)}</p>
            <p className="text-xs text-fg-3">{t("everyday.breathing.round", { n: run.round + 1, total })}</p>
          </div>
        )}
        {done && !run && <p className="text-sm text-success" role="status">{t("everyday.breathing.done")}</p>}
        {run
          ? <Button variant="secondary" onClick={() => setRun(null)}>{t("everyday.breathing.stop")}</Button>
          : <Button onClick={() => { setDone(false); setRun({ round: 0, step: 0, left: pattern[0].s }); }} data-testid="breath-start">{t("everyday.breathing.start")}</Button>}
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------- Bewegungs-Snacks
const COUNT_KEY = "cw-snacks";
const subscribe = (cb: () => void) => { window.addEventListener("storage", cb); return () => window.removeEventListener("storage", cb); };

export function SnacksCard({ initial, today, autoStart }: { initial: SnackSettings; today: string; autoStart: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [player, setPlayer] = useState<{ items: SnackKey[]; idx: number; left: number } | null>(null);
  const started = useRef(false);
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(COUNT_KEY), () => null);
  const count = (() => { try { const v = JSON.parse(raw ?? ""); return v.date === today ? Number(v.n) || 0 : 0; } catch { return 0; } })();

  const begin = () => {
    const slot = new Date().getHours();
    const items = snacksFor(today, slot);
    setPlayer({ items, idx: 0, left: SNACKS.find((x) => x.key === items[0])!.s });
  };
  useEffect(() => {
    if (autoStart && !started.current) { started.current = true; const id = setTimeout(begin, 0); return () => clearTimeout(id); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim ersten Laden aus der Erinnerung starten
  }, [autoStart]);
  useEffect(() => {
    if (!player || player.left <= 0) return;
    const id = setTimeout(() => setPlayer((p) => (p ? { ...p, left: p.left - 1 } : p)), 1000);
    return () => clearTimeout(id);
  }, [player]);

  const finish = () => {
    localStorage.setItem(COUNT_KEY, JSON.stringify({ date: today, n: count + 1 }));
    window.dispatchEvent(new StorageEvent("storage", { key: COUNT_KEY }));
    setPlayer(null);
  };
  const next = () => setPlayer((p) => {
    if (!p) return p;
    if (p.idx + 1 >= p.items.length) return p;
    const k = p.items[p.idx + 1];
    return { ...p, idx: p.idx + 1, left: SNACKS.find((x) => x.key === k)!.s };
  });
  const save = () => start(async () => {
    setMsg(null);
    const r = await saveSnackSettingsAction(s);
    setMsg(r.ok ? { ok: true, text: "everyday.snacks.saved" } : { ok: false, text: r.error });
    if (r.ok) router.refresh();
  });
  const hours = Array.from({ length: 19 }, (_, i) => i + 5);
  const cur = player ? player.items[player.idx] : null;
  return (
    <Card data-testid="everyday-snacks">
      <CardHeader title={<span className="flex items-center gap-2"><Armchair className="size-4 text-gold" aria-hidden />{t("everyday.snacks.title")}</span>} description={t("everyday.snacks.lead")} />
      <CardBody className="space-y-4">
        {player && cur ? (
          <div className="space-y-3 rounded-lg border border-gold/50 bg-gold/10 p-4" data-testid="snack-player">
            <p className="text-lg font-semibold">{t(`everyday.snacks.items.${cur}` as MessageKey)}</p>
            <p className="text-3xl font-semibold tabular-nums text-gold">{Math.floor(player.left / 60)}:{String(player.left % 60).padStart(2, "0")}</p>
            <div className="flex flex-wrap gap-2">
              {player.idx + 1 < player.items.length
                ? <Button variant="secondary" onClick={next}>{t("everyday.snacks.next")}</Button>
                : <Button onClick={finish} data-testid="snack-finish">{t("everyday.snacks.finish")}</Button>}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={begin} data-testid="snack-now">{t("everyday.snacks.now")}</Button>
            <span className="text-sm text-fg-2">{t("everyday.snacks.todayCount", { n: count })}</span>
          </div>
        )}
        <div className="space-y-3 border-t border-line pt-4">
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 accent-[var(--cw-accent)]" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} />
            {t("everyday.snacks.enabled")}
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="text-sm"><span className="mb-1 block text-fg-2">{t("everyday.snacks.from")}</span>
              <Select value={s.from_hour} onChange={(e) => setS({ ...s, from_hour: Number(e.target.value) })}>
                {hours.filter((h) => h <= 22).map((h) => <option key={h} value={h}>{h}:00</option>)}
              </Select>
            </label>
            <label className="text-sm"><span className="mb-1 block text-fg-2">{t("everyday.snacks.to")}</span>
              <Select value={s.to_hour} onChange={(e) => setS({ ...s, to_hour: Number(e.target.value) })}>
                {hours.filter((h) => h > s.from_hour).map((h) => <option key={h} value={h}>{h}:00</option>)}
              </Select>
            </label>
            <label className="text-sm"><span className="mb-1 block text-fg-2">{t("everyday.snacks.every")}</span>
              <Select value={s.every_min} onChange={(e) => setS({ ...s, every_min: Number(e.target.value) })}>
                {[45, 60, 90, 120].map((n) => <option key={n} value={n}>{t("everyday.snacks.everyOption", { n })}</option>)}
              </Select>
            </label>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 accent-[var(--cw-accent)]" checked={s.weekdays_only} onChange={(e) => setS({ ...s, weekdays_only: e.target.checked })} />
            {t("everyday.snacks.weekdays")}
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="secondary" loading={pending} onClick={save} data-testid="snack-save">{t("everyday.snacks.save")}</Button>
            {msg && <span className={cn("text-sm", msg.ok ? "text-success" : "text-danger")} role="status">{t(msg.text as MessageKey)}</span>}
          </div>
          <p className="text-xs text-fg-3">{t("everyday.snacks.hint")}</p>
        </div>
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------- Große Ansicht
export function LargeViewCard({ initial }: { initial: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const toggle = () => start(async () => {
    const next = !on;
    const r = await setLargeViewAction(next);
    if (r.ok) {
      setOn(next);
      if (next) document.documentElement.dataset.size = "large"; else delete document.documentElement.dataset.size;
      router.refresh();
    }
  });
  return (
    <Card data-testid="everyday-large">
      <CardHeader title={<span className="flex items-center gap-2"><Type className="size-4 text-gold" aria-hidden />{t("everyday.large.title")}</span>} description={t("everyday.large.lead")} />
      <CardBody>
        <button type="button" role="switch" aria-checked={on} disabled={pending} onClick={toggle} data-testid="large-toggle"
          className="flex min-h-11 items-center gap-3 text-sm">
          <span className={cn("relative h-7 w-12 rounded-full transition", on ? "bg-gold" : "bg-line")}>
            <span className={cn("absolute top-1 size-5 rounded-full bg-white transition-all", on ? "left-6" : "left-1")} />
          </span>
          {on ? t("everyday.large.on") : t("everyday.large.off")}
        </button>
      </CardBody>
    </Card>
  );
}
