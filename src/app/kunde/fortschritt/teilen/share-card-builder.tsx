"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Share2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { brand } from "@/config/brand";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { MAX_SHARE_STATS, SHARE_PERIODS, type ShareFormat, type SharePeriod, type ShareStat } from "@/lib/progress/share-card";

interface Option { key: ShareStat; label: string; value: string | null }

/** Auswahl, Vorschau und Teilen der Fortschrittskarte. Nichts ist vorausgewählt. */
export function ShareCardBuilder({ period, options, hasName, linkHint }: { period: SharePeriod; options: Option[]; hasName: boolean; linkHint: string }) {
  const { t } = useT();
  const router = useRouter();
  const [picked, setPicked] = useState<ShareStat[]>([]);
  const [format, setFormat] = useState<ShareFormat>("story");
  const [showName, setShowName] = useState(false);
  const [showLink, setShowLink] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const available = options.filter((o) => o.value !== null);

  const src = useMemo(() => {
    const p = new URLSearchParams({ format, period });
    if (picked.length) p.set("s", picked.join(","));
    if (showName) p.set("name", "1");
    if (showLink) p.set("link", "1");
    return `/kunde/fortschritt/teilen/bild?${p}`;
  }, [format, period, picked, showName, showLink]);

  const toggle = (k: ShareStat) => setPicked((cur) => cur.includes(k) ? cur.filter((x) => x !== k) : cur.length >= MAX_SHARE_STATS ? cur : [...cur, k]);

  async function imageFile() {
    const res = await fetch(src, { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    return new File([blob], `${brand.shortName.toLowerCase()}-${t("progress.share.fileName")}-${format}.png`, { type: "image/png" });
  }
  function download(file: File) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  async function run(mode: "share" | "download") {
    setBusy(true);
    setNotice(null);
    try {
      const file = await imageFile();
      if (mode === "share" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: t("progress.share.shareText", { product: brand.productName }) }).catch((e: unknown) => {
          if ((e as Error)?.name !== "AbortError") throw e;
        });
      } else {
        if (mode === "share") setNotice(t("progress.share.shareFallback"));
        download(file);
      }
    } catch {
      setNotice(t("progress.share.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <figure className="space-y-2 lg:sticky lg:top-6 lg:order-2 lg:self-start" data-testid="generator-preview">
        <div className={format === "story" ? "mx-auto max-w-[230px] sm:max-w-[300px]" : "mx-auto max-w-[300px] sm:max-w-[400px]"}>
          {/* eslint-disable-next-line @next/next/no-img-element -- serverseitig erzeugtes PNG, Vorschau ohne Optimierung */}
          <img key={src} src={src} alt={t("progress.share.previewAlt")} width={1080} height={format === "story" ? 1920 : 1080}
            className="h-auto w-full rounded-xl border border-line bg-black" data-testid="share-preview" />
        </div>
        <figcaption className="text-center text-xs text-fg-3">{t("progress.share.preview")}</figcaption>
      </figure>

      <Card className="lg:order-1">
        <CardBody className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("progress.share.period")}>
              {(p) => (
                <Select {...p} value={period} onChange={(e) => router.replace(`/kunde/fortschritt/teilen?zeitraum=${e.target.value}`, { scroll: false })} data-testid="share-period">
                  {SHARE_PERIODS.map((w) => <option key={w} value={w}>{t("progress.share.periodWeeks", { count: Number(w) })}</option>)}
                </Select>
              )}
            </Field>
            <Field label={t("progress.share.format")}>
              {(p) => (
                <Select {...p} value={format} onChange={(e) => setFormat(e.target.value as ShareFormat)} data-testid="share-format">
                  <option value="story">{t("progress.share.formatStory")}</option>
                  <option value="square">{t("progress.share.formatSquare")}</option>
                </Select>
              )}
            </Field>
          </div>

          <fieldset>
            <legend className="text-sm font-medium">{t("progress.share.statsLabel")}</legend>
            <p className="mt-1 text-xs text-fg-3">{t("progress.share.statsHint", { max: MAX_SHARE_STATS })}</p>
            {available.length === 0 ? (
              <Alert tone="info">{t("progress.share.noStats")}</Alert>
            ) : (
              <div className="mt-2 divide-y divide-line">
                {available.map((o) => (
                  <Checkbox key={o.key} name="stat" value={o.key} checked={picked.includes(o.key)} onChange={() => toggle(o.key)}
                    disabled={!picked.includes(o.key) && picked.length >= MAX_SHARE_STATS} data-testid={`share-stat-${o.key}`}
                    label={<span className="flex w-full flex-wrap justify-between gap-2"><span>{o.label}</span><span className="font-semibold text-gold">{o.value}</span></span>} />
                ))}
              </div>
            )}
          </fieldset>

          <fieldset className="border-t border-line pt-3">
            <legend className="sr-only">{t("progress.share.optionsLabel")}</legend>
            {hasName && <Checkbox checked={showName} onChange={(e) => setShowName(e.target.checked)} label={t("progress.share.showName")} data-testid="share-name" />}
            <Checkbox checked={showLink} onChange={(e) => setShowLink(e.target.checked)} data-testid="share-link"
              label={<span>{t("progress.share.showLink")}<span className="block text-xs text-fg-3">{linkHint}</span></span>} />
          </fieldset>

          <p className="text-xs text-fg-3">{t("progress.share.privacy")}</p>
          {notice && <p role="status" className="text-sm text-fg-2">{notice}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => run("share")} loading={busy} disabled={picked.length === 0} data-testid="share-button">
              <Share2 className="size-4" aria-hidden /> {t("progress.share.share")}
            </Button>
            <Button variant="secondary" onClick={() => run("download")} disabled={busy || picked.length === 0} data-testid="share-download">
              <Download className="size-4" aria-hidden /> {t("progress.share.download")}
            </Button>
          </div>
        </CardBody>
      </Card>

    </div>
  );
}
