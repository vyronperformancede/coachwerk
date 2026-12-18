"use client";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Textarea } from "@/components/ui/form";

/** M18: persönliche Worte im Abschluss-Bericht; bleiben nur im Browser und erscheinen beim Drucken. */
export function ClosingNote() {
  const { t } = useT();
  const [text, setText] = useState("");
  return (
    <div>
      <label className="block text-sm print:hidden">
        <span className="mb-1 block text-fg-2">{t("coachTools.closing.noteLabel")}</span>
        <Textarea rows={4} maxLength={1500} value={text} placeholder={t("coachTools.closing.notePlaceholder")} onChange={(e) => setText(e.target.value)} data-testid="closing-note" />
      </label>
      {text.trim() && <p className="hidden whitespace-pre-wrap text-sm print:block">{text}</p>}
    </div>
  );
}
