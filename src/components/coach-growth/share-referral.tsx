"use client";
import { useState } from "react";
import { Copy, Share2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";

export function ShareReferral({ url, text }: { url: string; text: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <div className="space-y-2">
      <p className="break-all rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-sm" data-testid="referral-url">{url}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={async () => { await navigator.clipboard?.writeText(url).catch(() => undefined); setCopied(true); }}>
          <Copy className="size-4" aria-hidden />{copied ? t("coachGrowth.client.copied") : t("coachGrowth.client.copy")}
        </Button>
        {canShare && (
          <Button variant="secondary" onClick={() => { navigator.share({ title: text, text, url }).catch(() => undefined); }}>
            <Share2 className="size-4" aria-hidden />{t("coachGrowth.client.share")}
          </Button>
        )}
      </div>
    </div>
  );
}
