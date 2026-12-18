"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Coffee, Moon, Settings2, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { CAFFEINE_PRESETS, CAFFEINE_SLEEP_THRESHOLD, HALF_LIFE_OPTIONS, caffeineCurve, caffeineDay, caffeineLevel, latestDoseTime } from "@/lib/nutrition/r2";
import { addCaffeineAction, removeCaffeineAction } from "../werkzeuge/actions";

export interface CaffeineEntry { id: string; takenAt: string; mg: number; kind: string }
interface Settings { bed: string; hl: number }
const KEY = "cw-caffeine";
const DEFAULTS: Settings = { bed: "22:30", hl: 5 };

function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { bed: /^\d{2}:\d{2}$/.test(s.bed) ? s.bed : DEFAULTS.bed, hl: HALF_LIFE_OPTIONS.includes(s.hl) ? s.hl : DEFAULTS.hl };
  } catch { return DEFAULTS; }
}
const atTime = (base: Date, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  return d.getTime();
};
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export function CaffeineClock({ entries }: { entries: CaffeineEntry[] }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [time, setTime] = useState("");
  const [custom, setCustom] = useState("");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; key: string } | null>(null);

  useEffect(() => {
    // Nach dem Laden im Browser: Uhrzeit und Einstellungen (nur auf diesem Gerät gespeichert)
    const tick = () => setNow(Date.now());
    /* eslint-disable react-hooks/set-state-in-effect -- einmaliges Laden aus localStorage und Uhrzeit nach dem Mounten */
    tick();
    setSettings(loadSettings());
    setTime(hhmm(new Date()));
    /* eslint-enable react-hooks/set-state-in-effect */
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);
  const save = (s: Settings) => { setSettings(s); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* privater Modus */ } };

  const view = useMemo(() => {
    if (now === null) return null;
    const today = new Date(now);
    const midnight = new Date(today); midnight.setHours(0, 0, 0, 0);
    let bed = atTime(today, settings.bed);
    // Schlafenszeit nach Mitternacht (z. B. 00:30) gehört zum heutigen Abend
    if (bed < atTime(today, "12:00")) bed += 86_400_000;
    const doses = entries.map((e) => ({ at: new Date(e.takenAt).getTime(), mg: e.mg }));
    const todays = doses.filter((d) => d.at >= midnight.getTime());
    const from = Math.min(atTime(today, "06:00"), ...todays.map((d) => d.at));
    const to = bed + 2 * 3_600_000;
    return {
      bed, from, to,
      level: Math.round(caffeineLevel(doses, now, settings.hl)),
      day: { ...caffeineDay(todays, bed, settings.hl), atBed: Math.round(caffeineLevel(doses, bed, settings.hl)) },
      latest: latestDoseTime(doses, bed, 95, settings.hl),
      curve: caffeineCurve(doses, from, to, settings.hl),
      midnight: midnight.getTime(),
    };
  }, [now, settings, entries]);

  const add = (kind: string, mg: number) => start(async () => {
    setMsg(null);
    const at = new Date(now ?? Date.now());
    if (/^\d{2}:\d{2}$/.test(time)) { const [h, m] = time.split(":").map(Number); at.setHours(h, m, 0, 0); }
    if (at.getTime() > Date.now() + 60_000) at.setDate(at.getDate() - 1); // 23:30 eingetragen kurz nach Mitternacht = gestern
    const r = await addCaffeineAction({ kind, mg, takenAt: at.toISOString() });
    setMsg(r.ok ? { tone: "ok", key: "nutriExtra.caffeine.added" } : { tone: "err", key: r.error });
    if (r.ok) { setCustom(""); router.refresh(); }
  });
  const remove = (id: string) => start(async () => {
    const r = await removeCaffeineAction(id);
    if (r.ok) router.refresh(); else setMsg({ tone: "err", key: r.error });
  });

  const fmtTime = (ms: number) => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
  const visible = view ? entries.filter((e) => new Date(e.takenAt).getTime() >= view.midnight - 6 * 3_600_000) : [];

  return (
    <div className="space-y-4">
      {view && (
        <div className="grid grid-cols-3 gap-2" data-testid="caffeine-stats">
          <Stat label={t("nutriExtra.caffeine.now")} value={t("nutriExtra.caffeine.mg", { mg: view.level })} />
          <Stat label={t("nutriExtra.caffeine.atBed", { time: fmtTime(view.bed) })} value={t("nutriExtra.caffeine.mg", { mg: view.day.atBed })} warn={view.day.sleepRisk} />
          <Stat label={t("nutriExtra.caffeine.today")} value={t("nutriExtra.caffeine.mg", { mg: view.day.total })} sub={t("nutriExtra.caffeine.ofLimit")} warn={view.day.overDay} />
        </div>
      )}
      {view && (
        <p className={cn("flex items-start gap-2 rounded-lg border px-3 py-2 text-sm", view.latest === null ? "border-warning/50 bg-warning/10" : "border-line bg-surface")} data-testid="caffeine-latest">
          <Moon className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
          {view.latest === null ? t("nutriExtra.caffeine.lastCupNone")
            : view.latest >= view.bed ? t("nutriExtra.caffeine.lastCupAnytime")
            : t("nutriExtra.caffeine.lastCup", { time: fmtTime(view.latest) })}
        </p>
      )}
      {view?.day.overDay && <Alert tone="warning">{t("nutriExtra.caffeine.warnDay")}</Alert>}
      {view?.day.overSingle && !view.day.overDay && <Alert tone="warning">{t("nutriExtra.caffeine.warnSingle")}</Alert>}

      {view && <Chart curve={view.curve} from={view.from} to={view.to} now={now!} bed={view.bed} fmt={fmtTime} />}

      <Card data-testid="caffeine-add">
        <CardHeader title={<span className="flex items-center gap-2"><Coffee className="size-4 text-gold" aria-hidden />{t("nutriExtra.caffeine.add")}</span>} />
        <CardBody className="space-y-3">
          <label className="flex items-center gap-2 text-sm">
            <span className="text-fg-2">{t("nutriExtra.caffeine.time")}</span>
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-32" />
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CAFFEINE_PRESETS.map((p) => (
              <button key={p.key} type="button" disabled={pending} onClick={() => add(p.key, p.mg)} data-testid={`caffeine-${p.key}`}
                className="flex min-h-11 flex-col items-start rounded-lg border border-line bg-surface px-3 py-2 text-left hover:border-gold disabled:opacity-60">
                <span className="text-sm font-medium">{t(`nutriExtra.caffeine.kinds.${p.key}` as MessageKey)}</span>
                <span className="text-xs tabular-nums text-fg-3">{t("nutriExtra.caffeine.mg", { mg: p.mg })}</span>
              </button>
            ))}
          </div>
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); const mg = Math.round(Number(custom)); if (mg >= 1 && mg <= 1000) add("custom", mg); }}>
            <label className="min-w-0 flex-1 text-sm">
              <span className="text-fg-2">{t("nutriExtra.caffeine.customMg")}</span>
              <Input type="number" inputMode="numeric" min={1} max={1000} value={custom} onChange={(e) => setCustom(e.target.value)} className="mt-1" />
            </label>
            <Button type="submit" variant="secondary" loading={pending}>{t("nutriExtra.caffeine.addCustom")}</Button>
          </form>
          {msg && <p className={cn("text-sm", msg.tone === "ok" ? "text-success" : "text-danger")} role="status">{t(msg.key as MessageKey)}</p>}
        </CardBody>
      </Card>

      <Card data-testid="caffeine-log">
        <CardHeader title={t("nutriExtra.caffeine.log")} />
        <CardBody>
          {!visible.length ? <p className="text-sm text-fg-2">{t("nutriExtra.caffeine.empty")}</p> : (
            <ul className="divide-y divide-line">
              {visible.slice().reverse().map((e) => (
                <li key={e.id} className="flex min-h-11 items-center gap-3 py-1 text-sm">
                  <span className="w-20 shrink-0 tabular-nums text-fg-3">{fmtTime(new Date(e.takenAt).getTime())}{view && new Date(e.takenAt).getTime() < view.midnight ? ` · ${t("nutriExtra.caffeine.yesterday")}` : ""}</span>
                  <span className="min-w-0 flex-1">{t(`nutriExtra.caffeine.kinds.${e.kind}` as MessageKey)}</span>
                  <span className="tabular-nums">{t("nutriExtra.caffeine.mg", { mg: e.mg })}</span>
                  <button type="button" onClick={() => remove(e.id)} disabled={pending} className="flex size-11 items-center justify-center rounded-lg text-fg-3 hover:bg-surface-2 hover:text-fg" aria-label={t("nutriExtra.caffeine.remove")}>
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={<span className="flex items-center gap-2"><Settings2 className="size-4 text-gold" aria-hidden />{t("nutriExtra.caffeine.settings")}</span>} />
        <CardBody className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="text-fg-2">{t("nutriExtra.caffeine.bedtime")}</span>
            <Input type="time" value={settings.bed} onChange={(e) => /^\d{2}:\d{2}$/.test(e.target.value) && save({ ...settings, bed: e.target.value })} className="mt-1" data-testid="caffeine-bed" />
          </label>
          <label className="text-sm">
            <span className="text-fg-2">{t("nutriExtra.caffeine.halfLife")}</span>
            <Select value={String(settings.hl)} onChange={(e) => save({ ...settings, hl: Number(e.target.value) })} className="mt-1">
              {HALF_LIFE_OPTIONS.map((h) => <option key={h} value={h}>{t("nutriExtra.caffeine.halfLifeOption", { h })}</option>)}
            </Select>
          </label>
          <p className="text-xs text-fg-3 sm:col-span-2">{t("nutriExtra.caffeine.halfLifeHint")}</p>
        </CardBody>
      </Card>
      <p className="text-xs text-fg-3">{t("nutriExtra.caffeine.disclaimer")}</p>
    </div>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className={cn("rounded-xl border bg-surface p-3", warn ? "border-warning/60" : "border-line")}>
      <p className="text-xs text-fg-3">{label}</p>
      <p className={cn("mt-1 text-xl font-semibold tabular-nums", warn && "text-warning")}>{value}</p>
      {sub && <p className="text-xs text-fg-3">{sub}</p>}
    </div>
  );
}

function Chart({ curve, from, to, now, bed, fmt }: { curve: { t: number; mg: number }[]; from: number; to: number; now: number; bed: number; fmt: (ms: number) => string }) {
  const { t } = useT();
  const W = 600, H = 220, P = 30;
  const max = Math.max(150, ...curve.map((c) => c.mg)) * 1.1;
  const x = (ms: number) => P + ((ms - from) / (to - from)) * (W - 2 * P);
  const y = (mg: number) => H - P - (mg / max) * (H - 2 * P);
  const path = curve.map((c, i) => `${i ? "L" : "M"}${x(c.t).toFixed(1)},${y(c.mg).toFixed(1)}`).join(" ");
  const area = `${path} L${x(to).toFixed(1)},${y(0)} L${x(from).toFixed(1)},${y(0)} Z`;
  const hours: number[] = [];
  const h0 = new Date(from); h0.setMinutes(0, 0, 0);
  for (let h = h0.getTime() + 3_600_000; h < to; h += 3 * 3_600_000) hours.push(h);
  return (
    <Card data-testid="caffeine-chart">
      <CardHeader title={t("nutriExtra.caffeine.chart")} />
      <CardBody>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={t("nutriExtra.caffeine.chart")}>
          <path d={area} className="fill-gold/15" />
          <path d={path} className="fill-none stroke-gold" strokeWidth={2.5} />
          <line x1={P} x2={W - P} y1={y(CAFFEINE_SLEEP_THRESHOLD)} y2={y(CAFFEINE_SLEEP_THRESHOLD)} className="stroke-fg-3" strokeDasharray="4 4" />
          <text x={W - P} y={y(CAFFEINE_SLEEP_THRESHOLD) - 4} textAnchor="end" className="fill-fg-3 text-[13px]">{t("nutriExtra.caffeine.chartThreshold")}</text>
          {now >= from && now <= to && (
            <g>
              <line x1={x(now)} x2={x(now)} y1={P / 2 + 6} y2={H - P} className="stroke-fg-2" strokeWidth={1} />
              <text x={x(now)} y={P / 2 + 2} textAnchor="middle" className="fill-fg-2 text-[13px]">{t("nutriExtra.caffeine.chartNow")}</text>
            </g>
          )}
          <line x1={x(bed)} x2={x(bed)} y1={P / 2} y2={H - P} className="stroke-gold" strokeDasharray="2 3" />
          <text x={x(bed) + 4} y={H - P - 6} className="fill-gold text-[13px]">{t("nutriExtra.caffeine.chartBed")}</text>
          {hours.map((h) => <text key={h} x={x(h)} y={H - 8} textAnchor="middle" className="fill-fg-3 text-[13px]">{fmt(h)}</text>)}
        </svg>
      </CardBody>
    </Card>
  );
}
