"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";

export function RefreshTarget({ clientId, action }: { clientId: string; action: (clientId: string) => Promise<{ ok: boolean; error?: string; message?: string }> }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      {msg && <span role="status" className="text-xs text-fg-3">{t(msg as MessageKey)}</span>}
      <Button size="sm" variant="ghost" loading={pending} onClick={() => start(async () => {
        const r = await action(clientId);
        setMsg(r.ok ? r.message ?? null : r.error ?? "errors.generic");
        router.refresh();
      })}>{t("nutriGoals.adaptive.refresh")}</Button>
    </span>
  );
}
