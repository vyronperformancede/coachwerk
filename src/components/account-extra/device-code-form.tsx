"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

/** Einstellungen: Code vom neuen Gerät eintippen (wenn dieses Gerät nicht scannen kann, z. B. Laptop). */
export function DeviceCodeForm() {
  const { t } = useT();
  const router = useRouter();
  const [code, setCode] = useState("");
  const clean = code.toUpperCase().replace(/[^A-Z2-9]/g, "");
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (clean.length === 8) router.push(`/verbinden?c=${clean}`); }}>
      <label className="min-w-0 flex-1 space-y-1 text-sm text-fg-2">
        <span>{t("accountExtra.device.codeLabel")}</span>
        <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder={t("accountExtra.device.codePlaceholder")} maxLength={9}
          autoCapitalize="characters" autoComplete="off" spellCheck={false} className="font-mono tracking-widest" data-testid="device-code-input" />
      </label>
      <Button type="submit" variant="secondary" disabled={clean.length !== 8}>{t("accountExtra.device.continue")}</Button>
    </form>
  );
}
