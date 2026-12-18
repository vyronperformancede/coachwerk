"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { REPLY_PROMISE_HOURS } from "@/lib/coach-tools/reply-promise";
import { saveReplyPromiseAction } from "@/server/coach-tools-actions";

export function ReplyPromiseForm({ hours, editable }: { hours: number | null; editable: boolean }) {
  const { t } = useT();
  const [value, setValue] = useState(String(hours ?? 0));
  const [state, setState] = useState<"idle" | "saved" | "error">("idle");
  const [pending, start] = useTransition();
  return (
    <form className="flex flex-wrap items-center gap-2" data-testid="reply-promise-form"
      onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveReplyPromiseAction(Number(value)); setState(r.ok ? "saved" : "error"); }); }}>
      <Select value={value} disabled={!editable} aria-label={t("coachTools.reply.settingTitle")} className="w-auto min-w-0 flex-1 sm:flex-none"
        onChange={(e) => { setValue(e.target.value); setState("idle"); }}>
        <option value="0">{t("coachTools.reply.none")}</option>
        {REPLY_PROMISE_HOURS.map((h) => <option key={h} value={h}>{t("coachTools.reply.hours", { n: h })}</option>)}
      </Select>
      {editable && <Button type="submit" size="sm" disabled={pending}>{t("coachTools.reply.save")}</Button>}
      {state === "saved" && <span className="text-sm text-success">{t("coachTools.reply.saved")}</span>}
      {state === "error" && <span className="text-sm text-danger">{t("errors.generic")}</span>}
    </form>
  );
}
