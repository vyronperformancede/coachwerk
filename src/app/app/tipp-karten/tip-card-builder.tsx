"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { TIP_KINDS, TIP_LIMITS, tipQuery, type TipKind } from "@/lib/tip-card";
import { locales, type Locale } from "@/i18n/config";

const PRESETS = ["water", "protein", "sleep", "carbs", "sweat", "habits", "consistency"] as const;
const PRESET_KIND: Record<(typeof PRESETS)[number], TipKind> = { water: "tip", protein: "tip", sleep: "tip", carbs: "myth", sweat: "myth", habits: "list", consistency: "quote" };

export function TipCardBuilder({ locale }: { locale: Locale }) {
  const { t } = useT();
  const [kind, setKind] = useState<TipKind>("tip");
  const [f, setF] = useState<"post" | "story">("post");
  const [title, setTitle] = useState(t("coachExtra.tips.presets.water.title"));
  const [body, setBody] = useState(t("coachExtra.tips.presets.water.body"));
  const [author, setAuthor] = useState("");
  const [lang, setLang] = useState<Locale>(locale);
  const [src, setSrc] = useState("");
  const [loading, setLoading] = useState(true);

  // Vorschau verzögert neu laden, damit nicht jeder Tastendruck ein Bild erzeugt
  useEffect(() => {
    const id = setTimeout(() => { setLoading(true); setSrc(`/app/tipp-karten/bild?${tipQuery({ kind, f, title, body, author, lang })}`); }, 450);
    return () => clearTimeout(id);
  }, [kind, f, title, body, author, lang]);

  const preset = (p: (typeof PRESETS)[number]) => {
    setKind(PRESET_KIND[p]);
    setTitle(t(`coachExtra.tips.presets.${p}.title` as MessageKey));
    setBody(t(`coachExtra.tips.presets.${p}.body` as MessageKey));
    setAuthor("");
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div className="lg:sticky lg:top-6 lg:order-2 lg:self-start" data-testid="tip-preview">
        <div className={cn("relative mx-auto overflow-hidden rounded-xl border border-line bg-surface-2", f === "post" ? "aspect-[4/5] max-w-sm" : "aspect-[9/16] max-w-xs")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- dynamisches PNG aus der eigenen Route */}
          {src && <img src={src} alt={t("coachExtra.tips.preview")} className="size-full object-contain" onLoad={() => setLoading(false)} onError={() => setLoading(false)} />}
          {loading && <span className="absolute inset-x-0 bottom-2 text-center text-xs text-fg-3" role="status">{t("coachExtra.tips.loading")}</span>}
        </div>
        <div className="mx-auto mt-3 flex max-w-sm justify-center">
          <a href={`${src}`} download={`tipp-${kind}-${f}.png`} className="inline-flex" data-testid="tip-download">
            <Button type="button" tabIndex={-1}><Download className="size-4" aria-hidden />{t("coachExtra.tips.download")}</Button>
          </a>
        </div>
        <p className="mx-auto mt-2 max-w-sm text-center text-xs text-fg-3">{t("coachExtra.tips.hint")}</p>
      </div>

      <div className="space-y-4 lg:order-1">
        <Card>
          <CardHeader title={t("coachExtra.tips.ideas")} />
          <CardBody className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p} type="button" onClick={() => preset(p)} className="min-h-9 rounded-full border border-line px-3 text-sm text-fg-2 hover:border-gold hover:text-fg">
                {t(`coachExtra.tips.presets.${p}.label` as MessageKey)}
              </button>
            ))}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("coachExtra.tips.content")} />
          <CardBody className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={t("coachExtra.tips.kind")}>
              {TIP_KINDS.map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
                  className={cn("min-h-11 rounded-lg border px-3 text-sm", kind === k ? "border-gold text-gold" : "border-line text-fg-2 hover:text-fg")}>
                  {t(`coachExtra.tips.kinds.${k}` as MessageKey)}
                </button>
              ))}
            </div>
            {kind !== "quote" && (
              <label className="block text-sm">
                <span className="text-fg-2">{kind === "myth" ? t("coachExtra.tips.mythLabel") : t("coachExtra.tips.titleLabel")}</span>
                <Input value={title} maxLength={TIP_LIMITS.title} onChange={(e) => setTitle(e.target.value)} className="mt-1" />
              </label>
            )}
            <label className="block text-sm">
              <span className="text-fg-2">{t(`coachExtra.tips.bodyLabel.${kind}` as MessageKey)}</span>
              <Textarea value={body} maxLength={TIP_LIMITS.body} rows={kind === "list" ? 6 : 5} onChange={(e) => setBody(e.target.value)} className="mt-1" />
              <span className="mt-1 block text-xs text-fg-3">{body.length} / {TIP_LIMITS.body}</span>
            </label>
            {kind === "quote" && (
              <label className="block text-sm">
                <span className="text-fg-2">{t("coachExtra.tips.author")}</span>
                <Input value={author} maxLength={TIP_LIMITS.author} onChange={(e) => setAuthor(e.target.value)} className="mt-1" placeholder={t("coachExtra.tips.authorPlaceholder")} />
              </label>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("coachExtra.tips.format")} />
          <CardBody className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="text-fg-2">{t("coachExtra.tips.format")}</span>
              <Select value={f} onChange={(e) => setF(e.target.value === "story" ? "story" : "post")} className="mt-1">
                <option value="post">{t("coachExtra.tips.formats.post")}</option>
                <option value="story">{t("coachExtra.tips.formats.story")}</option>
              </Select>
            </label>
            <label className="text-sm">
              <span className="text-fg-2">{t("coachExtra.tips.language")}</span>
              <Select value={lang} onChange={(e) => setLang(e.target.value as Locale)} className="mt-1">
                {locales.map((l) => <option key={l} value={l}>{t(`common.localeNames.${l}` as MessageKey)}</option>)}
              </Select>
            </label>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
