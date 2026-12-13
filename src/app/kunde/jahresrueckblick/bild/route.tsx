import { NextResponse, type NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { brand } from "@/config/brand";
import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import { intlTag } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { requireClient } from "@/server/auth";
import { loadYearReview, reviewToday } from "@/server/year-review";
import { loadShareAssets } from "@/server/share-assets";
import { rateLimit } from "@/lib/rate-limit";
import { displayUrl, SHARE_FORMATS } from "@/lib/progress/share-card";
import { pickYear, yearDisplay, yearQuerySchema, type YearStat } from "@/lib/progress/year-review";

const GOLD = brand.gold;
const BG = brand.themeColor;

/**
 * Jahresrückblick als PNG (Story 9:16 oder Beitrag 1:1). Werte werden serverseitig aus den eigenen
 * Daten berechnet; die URL enthält nur die Auswahl, keine Werte. Nichts wird gespeichert.
 */
export async function GET(request: NextRequest) {
  const { user, clientId, membership } = await requireClient();
  if (!rateLimit(`year-card:${user.id}`, 60, 60_000)) return new NextResponse(null, { status: 429 });
  const q = yearQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  const today = await reviewToday(membership.organizationId);
  const year = pickYear(q.year, today);
  const { t, locale } = await getT();
  const [review, { logo, fonts }] = await Promise.all([
    loadYearReview({ clientId, personal: membership.kind === "personal", year }),
    loadShareAssets(),
  ]);
  const fmt = (n: number, d = 0) => formatNumber(n, locale, d);
  const picked = q.s.filter((k) => review.values[k] !== null);
  const qr = q.link ? await QRCode.toDataURL(review.link, { margin: 1, width: 360, color: { dark: "#080808", light: "#ffffff" } }) : null;
  const nb = (s: string) => s.replaceAll("-", "‑");

  const { width, height } = SHARE_FORMATS[q.format];
  const story = q.format === "story";
  // Lieblingsübung bekommt eine eigene, volle Zeile (Name kann lang sein)
  const numbers = picked.filter((k) => k !== "top_exercise");
  const top = picked.includes("top_exercise") ? review.values.top_exercise : null;
  const cols = story ? 2 : numbers.length > 4 ? 3 : 2;
  const tile = (k: YearStat) => {
    const d = yearDisplay(k, review.values[k]!, review.unitSystem, fmt);
    const unit = d.unit && d.unit !== "sets" ? t(`loyalty.yearReview.units.${d.unit}` as MessageKey) : null;
    return (
      <div key={k} style={{ display: "flex", flexDirection: "column", width: `${100 / cols}%`, padding: story ? "26px 18px" : "16px 14px" }}>
        <div style={{ display: "flex", alignItems: "baseline", color: GOLD, fontWeight: 800, lineHeight: 1, letterSpacing: -2 }}>
          <span style={{ fontSize: story ? 116 : 84 }}>{d.big}</span>
          {unit && <span style={{ fontSize: story ? 52 : 38, marginLeft: 10 }}>{unit}</span>}
        </div>
        <div style={{ marginTop: story ? 14 : 8, fontSize: story ? 34 : 26, color: "#D8D8D8" }}>{t(`loyalty.yearReview.stats.${k}` as MessageKey)}</div>
      </div>
    );
  };
  const title = (q.name && review.firstName
    ? t("loyalty.yearReview.card.titleName", { name: review.firstName, year })
    : t("loyalty.yearReview.card.title", { year })).toLocaleUpperCase(intlTag(locale));

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: BG, color: "#F5F5F5", fontFamily: "Inter, InterExt",
        backgroundImage: `radial-gradient(circle at 50% ${story ? "30%" : "35%"}, rgba(207,174,90,0.22) 0%, rgba(8,8,8,0) 62%)`,
        padding: story ? "100px 80px 90px" : "56px 64px 52px" }}>
        <div style={{ display: "flex", justifyContent: story ? "center" : "flex-start" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori rendert nur <img> */}
          <img src={logo} width={story ? 480 : 300} height={story ? 161 : 101} alt="" />
        </div>

        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          <div style={{ display: "flex", justifyContent: story ? "center" : "flex-start", fontSize: story ? 64 : 46, fontWeight: 800, letterSpacing: 4, color: "#F5F5F5", textAlign: story ? "center" : "left" }}>
            {title}
          </div>
          <div style={{ display: "flex", justifyContent: story ? "center" : "flex-start", marginTop: 12, marginBottom: story ? 40 : 20 }}>
            <div style={{ width: story ? 160 : 120, height: 6, background: GOLD, borderRadius: 3 }} />
          </div>
          {picked.length === 0 ? (
            <div style={{ display: "flex", justifyContent: story ? "center" : "flex-start", fontSize: story ? 60 : 48, fontWeight: 800, color: GOLD }}>{t("loyalty.yearReview.card.empty")}</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", flexWrap: "wrap" }}>{numbers.map(tile)}</div>
              {top && (
                <div style={{ display: "flex", flexDirection: "column", marginTop: story ? 20 : 8, padding: story ? "26px 18px" : "12px 14px", borderTop: "2px solid rgba(207,174,90,0.35)" }}>
                  <div style={{ fontSize: story ? 34 : 26, color: "#D8D8D8" }}>{t("loyalty.yearReview.stats.top_exercise")}</div>
                  <div style={{ marginTop: 8, fontSize: story ? 72 : 52, fontWeight: 800, color: GOLD, lineHeight: 1.05 }}>{nb(top.label ?? "")}</div>
                  <div style={{ marginTop: 6, fontSize: story ? 30 : 24, color: "#A0A0A0" }}>{t("loyalty.yearReview.units.sets", { count: fmt(top.value) })}</div>
                </div>
              )}
            </div>
          )}
        </div>

        {qr ? (
          <div style={{ display: "flex", alignItems: "center", gap: 36, justifyContent: story ? "center" : "flex-start" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Satori rendert nur <img> */}
            <img src={qr} width={story ? 190 : 130} height={story ? 190 : 130} alt="" style={{ borderRadius: 16 }} />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: story ? 38 : 28, fontWeight: 800 }}>{t("loyalty.yearReview.card.cta", { product: nb(brand.productName) })}</div>
              <div style={{ marginTop: 10, fontSize: story ? 32 : 24, color: GOLD }}>{nb(displayUrl(review.link))}</div>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", justifyContent: story ? "center" : "flex-start", fontSize: story ? 30 : 22, letterSpacing: 6, color: "#A0A0A0" }}>{brand.claim}</div>
        )}
      </div>
    ),
    { width, height, fonts, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } },
  );
}
