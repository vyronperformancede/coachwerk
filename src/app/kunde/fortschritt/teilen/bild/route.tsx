import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { brand } from "@/config/brand";
import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import { intlTag } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { requireClient } from "@/server/auth";
import { loadShareStats } from "@/server/share-card";
import { rateLimit } from "@/lib/rate-limit";
import { SHARE_FORMATS, displayUrl, formatSigned, parseShareQuery, type ShareStat } from "@/lib/progress/share-card";

const GOLD = brand.gold;
const BG = brand.themeColor;

/** Logo und Schrift einmal je Server-Instanz laden (Logo aus dem Branding-Paket, unverändert). */
let assets: Promise<{ logo: string; fonts: { name: string; data: Buffer; weight: 400 | 800; style: "normal" }[] }> | null = null;
function loadAssets() {
  assets ??= (async () => {
    const root = process.cwd();
    const [logo, ...fonts] = await Promise.all([
      readFile(path.join(root, "assets/brand/ai1/header-horizontal.png")),
      ...(["latin-400", "latin-ext-400", "latin-800", "latin-ext-800"] as const).map((f) => readFile(path.join(root, `assets/fonts/inter-${f}-normal.woff`))),
    ]);
    return {
      logo: `data:image/png;base64,${logo.toString("base64")}`,
      fonts: fonts.map((data, i) => ({ name: i % 2 ? "InterExt" : "Inter", data, weight: (i < 2 ? 400 : 800) as 400 | 800, style: "normal" as const })),
    };
  })();
  assets.catch(() => { assets = null; });
  return assets;
}

/**
 * Fortschrittskarte als PNG (Story 9:16 oder Beitrag 1:1). Werte werden serverseitig aus den
 * eigenen Daten berechnet; die URL enthält nur die Auswahl, keine Werte. Nichts wird gespeichert.
 */
export async function GET(request: NextRequest) {
  const { user, clientId, membership } = await requireClient();
  if (!rateLimit(`share-card:${user.id}`, 60, 60_000)) return new NextResponse(null, { status: 429 });
  const q = parseShareQuery(request.nextUrl.searchParams);
  const { t, locale } = await getT();
  const [stats, { logo, fonts }] = await Promise.all([
    loadShareStats({ clientId, orgId: membership.organizationId, personal: membership.kind === "personal", period: q.period }),
    loadAssets(),
  ]);
  const picked = q.s.filter((k) => stats.values[k] !== null);
  const valueText = (k: ShareStat) => {
    const v = stats.values[k]!;
    return k === "weight" ? formatSigned(v, stats.weightUnit, locale) : formatNumber(v, locale, 0);
  };
  const label = (k: ShareStat) => t(`progress.share.card.${k}` as MessageKey);
  const periodText = t("progress.share.card.period", { count: Number(q.period) });
  const qr = q.link ? await QRCode.toDataURL(stats.link, { margin: 1, width: 360, color: { dark: "#080808", light: "#ffffff" } }) : null;

  const { width, height } = SHARE_FORMATS[q.format];
  const story = q.format === "story";
  const [hero, ...rest] = picked;
  const nb = (s: string) => s.replaceAll("-", "‑");

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: BG, color: "#F5F5F5", fontFamily: "Inter, InterExt",
        backgroundImage: `radial-gradient(circle at 50% ${story ? "38%" : "45%"}, rgba(207,174,90,0.20) 0%, rgba(8,8,8,0) 60%)`,
        padding: story ? "110px 90px 100px" : "64px 72px 60px" }}>
        {/* Kopf: Header-Logo aus dem Branding-Paket, proportional verkleinert */}
        <div style={{ display: "flex", justifyContent: story ? "center" : "flex-start" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori rendert nur <img> */}
          <img src={logo} width={story ? 560 : 360} height={story ? 188 : 121} alt="" />
        </div>

        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center", alignItems: story ? "center" : "flex-start", textAlign: story ? "center" : "left" }}>
          <div style={{ fontSize: story ? 34 : 28, letterSpacing: 8, color: GOLD, fontWeight: 800 }}>
            {(q.name && stats.firstName ? t("progress.share.card.titleName", { name: stats.firstName }) : t("progress.share.card.title")).toLocaleUpperCase(intlTag(locale))}
          </div>
          {hero ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: story ? "center" : "flex-start", width: "100%" }}>
              <div style={{ marginTop: story ? 40 : 18, fontSize: story ? (hero === "weight" ? 190 : 230) : 150, fontWeight: 800, lineHeight: 1, color: GOLD, letterSpacing: -4 }}>{valueText(hero)}</div>
              <div style={{ marginTop: story ? 28 : 16, fontSize: story ? 48 : 38, fontWeight: 800 }}>{label(hero)}</div>
              <div style={{ marginTop: 10, fontSize: story ? 36 : 30, color: "#A0A0A0" }}>{periodText}</div>
              {rest.length > 0 && (
                <div style={{ display: "flex", flexDirection: story ? "column" : "row", marginTop: story ? 80 : 40, width: story ? "100%" : "auto", gap: story ? 0 : 56 }}>
                  {rest.map((k) => (
                    <div key={k} style={{ display: "flex", flexDirection: story ? "row" : "column", alignItems: story ? "center" : "flex-start", justifyContent: story ? "space-between" : "flex-start",
                      borderTop: story ? "2px solid rgba(207,174,90,0.35)" : "none", borderLeft: story ? "none" : `4px solid ${GOLD}`, padding: story ? "30px 10px" : "4px 0 4px 22px" }}>
                      <div style={{ fontSize: story ? 40 : 28, color: "#D0D0D0" }}>{label(k)}</div>
                      <div style={{ fontSize: story ? 64 : 56, fontWeight: 800, color: GOLD }}>{valueText(k)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div style={{ marginTop: 40, fontSize: story ? 64 : 52, fontWeight: 800, maxWidth: 820 }}>{t("progress.share.card.empty")}</div>
          )}
        </div>

        {/* Fuß: Link + QR-Code (optional) oder Slogan */}
        {qr ? (
          <div style={{ display: "flex", alignItems: "center", gap: 36, justifyContent: story ? "center" : "flex-start" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Satori rendert nur <img> */}
            <img src={qr} width={story ? 200 : 150} height={story ? 200 : 150} alt="" style={{ borderRadius: 16 }} />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: story ? 38 : 30, fontWeight: 800 }}>{t("progress.share.card.cta", { product: nb(brand.productName) })}</div>
              <div style={{ marginTop: 10, fontSize: story ? 32 : 26, color: GOLD }}>{nb(displayUrl(stats.link))}</div>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", justifyContent: story ? "center" : "flex-start", fontSize: story ? 30 : 24, letterSpacing: 6, color: "#A0A0A0" }}>{brand.claim}</div>
        )}
      </div>
    ),
    {
      width, height, fonts,
      headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
    },
  );
}
