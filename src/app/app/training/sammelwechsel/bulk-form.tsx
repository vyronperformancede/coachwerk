"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { bulkPlanChangeAction } from "@/server/coach-s3-actions";
import type { BulkSource, BulkTarget, PlanKind } from "@/server/bulk-plan";

export function BulkPlanForm({ kind, sources, targets, today, locale }: { kind: PlanKind; sources: BulkSource[]; targets: BulkTarget[]; today: string; locale: string }) {
  const { t } = useT();
  const router = useRouter();
  const [fromKey, setFromKey] = useState(sources[0]?.key ?? "");
  const source = sources.find((s) => s.key === fromKey) ?? null;
  const [picked, setPicked] = useState<Set<string>>(() => new Set(sources[0]?.clients.map((c) => c.id) ?? []));
  const [toId, setToId] = useState("");
  const [start, setStart] = useState(today);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, run] = useTransition();
  const fmt = (d: string) => new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const choices = useMemo(() => targets.filter((x) => x.id !== fromKey), [targets, fromKey]);
  const target = choices.find((x) => x.id === toId);

  function pickSource(key: string) {
    setFromKey(key); setToId(""); setMsg(null);
    setPicked(new Set(sources.find((s) => s.key === key)?.clients.map((c) => c.id) ?? []));
  }
  const toggle = (id: string) => setPicked((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  function submit() {
    setMsg(null);
    run(async () => {
      const r = await bulkPlanChangeAction({ kind, fromKey, toId, clientIds: [...picked], startDate: start });
      if (r.ok) { setMsg({ ok: true, text: t("coachS3.bulk.done", { count: r.count ?? 0 }) }); router.refresh(); }
      else setMsg({ ok: false, text: t(r.error as MessageKey) });
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
      <Card>
        <CardHeader title={t("coachS3.bulk.from")} description={t("coachS3.bulk.fromHint")} />
        <CardBody className="space-y-4">
          <Field label={t("coachS3.bulk.from")}>{(p) => (
            <Select {...p} value={fromKey} onChange={(e) => pickSource(e.target.value)} data-testid="bulk-from">
              {sources.map((s) => <option key={s.key} value={s.key}>{s.name} ({s.clients.length})</option>)}
            </Select>
          )}</Field>
          {source && (
            <div>
              <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                <span className="font-medium">{t("coachS3.bulk.clients", { count: picked.size })}</span>
                <span className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setPicked(new Set(source.clients.map((c) => c.id)))}>{t("coachS3.bulk.all")}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>{t("coachS3.bulk.none")}</Button>
                </span>
              </div>
              <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-lg border border-line" data-testid="bulk-clients">
                {source.clients.map((c) => (
                  <li key={c.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                      <input type="checkbox" className="size-4 accent-[var(--cw-accent)]" checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
                      <span className="min-w-0 flex-1 truncate">{c.name}</span>
                      {c.individual && <Badge>{t("coachS3.bulk.individual")}</Badge>}
                      {c.status === "scheduled" && <Badge tone="warning">{t("coachS3.bulk.scheduled", { date: fmt(c.start) })}</Badge>}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("coachS3.bulk.to")} />
        <CardBody className="space-y-4">
          {!choices.length ? <p className="text-sm text-fg-2">{t("coachS3.bulk.noTargets")}</p> : (
            <>
              <Field label={t("coachS3.bulk.to")}>{(p) => (
                <Select {...p} value={toId} onChange={(e) => setToId(e.target.value)} data-testid="bulk-to">
                  <option value="">{t("coachS3.bulk.toPlaceholder")}</option>
                  {choices.map((x) => <option key={x.id} value={x.id}>{x.name}{x.template ? ` · ${t("coachS3.bulk.template")}` : ""}</option>)}
                </Select>
              )}</Field>
              <Field label={t("coachS3.bulk.start")}>{(p) => <Input {...p} type="date" min={today} value={start} onChange={(e) => setStart(e.target.value)} data-testid="bulk-start" />}</Field>
              {source && target && picked.size > 0 && (
                <p className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface-2 p-3 text-sm" data-testid="bulk-summary">
                  <ArrowRight className="size-4 shrink-0 text-gold" aria-hidden />
                  {t("coachS3.bulk.summary", { count: picked.size, from: source.name, to: target.name, date: fmt(start) })}
                </p>
              )}
              <Button onClick={submit} loading={pending} disabled={!toId || !picked.size || !start} data-testid="bulk-submit">{t("coachS3.bulk.submit", { count: picked.size })}</Button>
            </>
          )}
          {msg && <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert>}
        </CardBody>
      </Card>
    </div>
  );
}
