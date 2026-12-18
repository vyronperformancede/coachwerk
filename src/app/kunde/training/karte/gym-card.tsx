"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Printer } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";

interface Item { name: string; line: string; rest: string; group: string }

const W = 1170;
const H = 2532;

/** Zeichnet das Sperrbildschirm-Bild (Hochformat, dunkel, Gold-Akzent) auf ein Canvas. */
async function drawWallpaper(props: { program: string; title: string; items: Item[]; footer: string; scan: string; qr: string }) {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#080808"; g.fillRect(0, 0, W, H);
  const pad = 90;
  // Oben bleibt Platz für Uhrzeit und Datum des Sperrbildschirms
  let y = 900;
  g.fillStyle = "#d4af37"; g.font = "600 40px system-ui, sans-serif";
  g.fillText(props.program.toUpperCase().slice(0, 40), pad, y); y += 70;
  g.fillStyle = "#f5f5f5"; g.font = "700 64px system-ui, sans-serif";
  g.fillText(props.title.slice(0, 32), pad, y); y += 50;
  g.fillStyle = "#d4af37"; g.fillRect(pad, y, 120, 6); y += 70;
  const maxItems = Math.min(props.items.length, 10);
  for (let i = 0; i < maxItems; i++) {
    const it = props.items[i];
    g.fillStyle = "#f5f5f5"; g.font = "600 46px system-ui, sans-serif";
    const name = `${it.group ? `${it.group} ` : ""}${it.name}`;
    g.fillText(name.length > 34 ? `${name.slice(0, 33)}…` : name, pad, y); y += 54;
    g.fillStyle = "#a0a0a0"; g.font = "400 38px system-ui, sans-serif";
    g.fillText([it.line, it.rest].filter(Boolean).join(" · ").slice(0, 48), pad, y); y += 74;
  }
  if (props.items.length > maxItems) { g.fillStyle = "#a0a0a0"; g.fillText(`+ ${props.items.length - maxItems}`, pad, y); }
  const img = new Image();
  img.src = props.qr;
  await img.decode();
  const q = 220;
  g.fillStyle = "#ffffff"; g.fillRect(W - pad - q - 20, H - 420 - 20, q + 40, q + 40);
  g.drawImage(img, W - pad - q, H - 420, q, q);
  g.fillStyle = "#a0a0a0"; g.font = "400 34px system-ui, sans-serif";
  g.fillText(props.scan, pad, H - 330);
  g.fillStyle = "#d4af37"; g.font = "600 34px system-ui, sans-serif";
  g.fillText(props.footer, pad, H - 280);
  return c.toDataURL("image/png");
}

/** Gym-Karte im Taschenformat (druckbar) plus Download als Sperrbildschirm-Bild. */
export function GymCard({ program, title, items, footer }: { program: string; title: string; items: Item[]; footer: string }) {
  const { t } = useT();
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    // QR-Code entsteht lokal im Browser
    QRCode.toDataURL(`${window.location.origin}/kunde/training`, { margin: 1, width: 300, color: { dark: "#080808", light: "#ffffff" } })
      .then((d) => { if (alive) setQr(d); }, () => setQr(null));
    return () => { alive = false; };
  }, []);

  const download = async () => {
    if (!qr) return;
    setBusy(true);
    try {
      const url = await drawWallpaper({ program, title, items, footer, scan: t("gymTools.card.scan"), qr });
      const a = document.createElement("a");
      a.href = url; a.download = "gym-karte.png"; a.click();
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <article data-testid="gym-card"
        className="mx-auto w-full max-w-[22rem] rounded-2xl border-2 border-gold/60 bg-bg-2 p-4 shadow-lg print:max-w-[9cm] print:break-inside-avoid print:border-black print:shadow-none">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-gold print:text-black">{program}</p>
        <h2 className="text-lg font-bold leading-tight">{title}</h2>
        <ol className="mt-3 space-y-2">
          {items.map((it, i) => (
            <li key={i} className="border-b border-line pb-1.5 last:border-0">
              <p className="text-sm font-semibold leading-snug [overflow-wrap:anywhere]">{it.group && <span className="mr-1 text-gold">{it.group}</span>}{it.name}</p>
              <p className="text-xs text-fg-2 tabular-nums">{[it.line, it.rest].filter(Boolean).join(" · ")}</p>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex items-end justify-between gap-3">
          <div className="text-[10px] text-fg-3">
            <p>{t("gymTools.card.scan")}</p>
            <p className="font-semibold text-gold print:text-black">{footer}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- lokal erzeugter QR-Code */}
          {qr && <img src={qr} alt="" width={72} height={72} className="rounded bg-white p-1" />}
        </div>
      </article>
      <div className="flex flex-wrap justify-center gap-2 print:hidden">
        <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" aria-hidden />{t("gymTools.card.print")}</Button>
        <Button onClick={download} disabled={!qr || busy} data-testid="gym-card-wallpaper"><Download className="size-4" aria-hidden />{t("gymTools.card.wallpaper")}</Button>
      </div>
      <p className="text-center text-xs text-fg-3 print:hidden">{t("gymTools.card.wallpaperHint")}</p>
    </div>
  );
}
