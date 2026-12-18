import { NextResponse, type NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";
import { getLocale } from "@/i18n/server";
import { dictionaries } from "@/i18n/dictionaries";
import { createTranslator, type MessageKey } from "@/i18n/translate";
import { intlTag, type Locale } from "@/i18n/config";
import { requireStaff } from "@/server/auth";
import { loadLogoDataUrl } from "@/server/social-post";
import { loadShareAssets } from "@/server/share-assets";
import { loadTipBranding } from "@/server/tip-card";
import { rateLimit } from "@/lib/rate-limit";
import { displayUrl } from "@/lib/progress/share-card";
import { accentOrGold } from "@/lib/social-post";
import { SOCIAL_FORMATS, bodySize, listLines, parseTipQuery } from "@/lib/tip-card";

const FG = "#F5F5F5";
const MUTED = "#A0A0A0";

/** Tipp-Karte als PNG (Beitrag 4:5 oder Story 9:16) im Branding des Coaches. Text kommt aus der Adresse, nichts wird gespeichert. */
export async function GET(request: NextRequest) {
  const { user, membership } = await requireStaff();
  if (membership.kind === "personal") return new NextResponse(null, { status: 403 });
  if (!rateLimit(`tip-card:${user.id}`, 120, 60_000)) return new NextResponse(null, { status: 429 });
  const q = parseTipQuery(request.nextUrl.searchParams);
  const locale: Locale = q.lang ?? (await getLocale());
  const t = createTranslator(dictionaries[locale]);
  const tag = intlTag(locale);
  const org = await loadTipBranding(membership.organizationId);
  const [{ fonts }, logo] = await Promise.all([loadShareAssets(), loadLogoDataUrl(org.logoPath)]);
  const { width, height } = SOCIAL_FORMATS[q.f];
  const story = q.f === "story";
  const accent = accentOrGold(org.accent, brand.gold);
  const nb = (s: string) => s.replaceAll("-", "‑");
  const title = q.title || t("coachExtra.tips.placeholderTitle");
  const text = q.body || t("coachExtra.tips.placeholderBody");

  const header = (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- Satori rendert nur <img>
        <img src={logo.src} height={story ? 110 : 90} width={Math.round((story ? 110 : 90) * logo.ratio)} alt="" style={{ objectFit: "contain" }} />
      ) : (
        <div style={{ fontSize: story ? 44 : 38, fontWeight: 800, color: accent, maxWidth: 700 }}>{nb(org.name)}</div>
      )}
      <div style={{ display: "flex", fontSize: story ? 26 : 22, letterSpacing: 6, color: accent, fontWeight: 800 }}>
        {t(`coachExtra.tips.kicker.${q.kind}` as MessageKey).toLocaleUpperCase(tag)}
      </div>
    </div>
  );

  let body: React.ReactNode;
  if (q.kind === "list") {
    const lines = listLines(text);
    body = (
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        <div style={{ fontSize: story ? 84 : 70, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2 }}>{title}</div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: story ? 70 : 44 }}>
          {lines.map((l, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", padding: story ? "24px 0" : "18px 0", borderBottom: i < lines.length - 1 ? `2px solid ${accent}33` : "none" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: story ? 76 : 64, height: story ? 76 : 64, borderRadius: 999, background: accent, color: "#0A0A0A", fontSize: story ? 40 : 34, fontWeight: 800, flexShrink: 0 }}>{String(i + 1)}</div>
              <div style={{ marginLeft: 30, fontSize: story ? 46 : 40, lineHeight: 1.25 }}>{l}</div>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (q.kind === "quote") {
    body = (
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        <div style={{ fontSize: story ? 260 : 220, lineHeight: 0.8, color: accent, fontWeight: 800 }}>“</div>
        <div style={{ fontSize: bodySize(text.length, story) + 6, fontWeight: 800, lineHeight: 1.25 }}>{text}</div>
        <div style={{ marginTop: 40, fontSize: story ? 40 : 34, color: accent }}>{`— ${q.author || org.name}`}</div>
      </div>
    );
  } else if (q.kind === "myth") {
    body = (
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        <div style={{ display: "flex", fontSize: story ? 32 : 28, fontWeight: 800, letterSpacing: 5, color: "#E5484D" }}>{t("coachExtra.tips.myth").toLocaleUpperCase(tag)}</div>
        <div style={{ fontSize: story ? 72 : 60, fontWeight: 800, lineHeight: 1.12, marginTop: 14, color: "#D0D0D0", textDecoration: "line-through", textDecorationColor: "#E5484D" }}>{title}</div>
        <div style={{ display: "flex", fontSize: story ? 32 : 28, fontWeight: 800, letterSpacing: 5, color: accent, marginTop: story ? 80 : 54 }}>{t("coachExtra.tips.fact").toLocaleUpperCase(tag)}</div>
        <div style={{ fontSize: bodySize(text.length, story), fontWeight: 700, lineHeight: 1.25, marginTop: 14 }}>{text}</div>
      </div>
    );
  } else {
    body = (
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        <div style={{ display: "flex", width: 120, height: 10, borderRadius: 999, background: accent, marginBottom: story ? 48 : 36 }} />
        <div style={{ fontSize: story ? 92 : 78, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>{title}</div>
        <div style={{ fontSize: bodySize(text.length, story), lineHeight: 1.3, marginTop: story ? 56 : 40, color: "#E2E2E2" }}>{text}</div>
      </div>
    );
  }

  const footer = (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", borderTop: `2px solid ${accent}55`, paddingTop: 26 }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: story ? 34 : 30, fontWeight: 800 }}>{nb(t("coachExtra.tips.cta"))}</div>
        <div style={{ marginTop: 8, fontSize: story ? 28 : 24, color: accent }}>{nb(org.siteUrl ? displayUrl(org.siteUrl) : org.name)}</div>
      </div>
      {!org.whiteLabel && <div style={{ display: "flex", fontSize: 20, color: MUTED }}>{nb(t("socialPost.card.madeWith"))}</div>}
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: brand.themeColor, color: FG, fontFamily: "Inter, InterExt",
        backgroundImage: `radial-gradient(circle at 85% 8%, ${accent}38 0%, rgba(8,8,8,0) 45%), radial-gradient(circle at 10% 95%, ${accent}22 0%, rgba(8,8,8,0) 40%)`,
        padding: story ? "120px 80px 110px" : "64px 72px 56px" }}>
        {header}
        {body}
        {footer}
      </div>
    ),
    { width, height, fonts, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } },
  );
}
