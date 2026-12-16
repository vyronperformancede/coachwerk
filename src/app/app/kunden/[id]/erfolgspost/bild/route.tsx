import { NextResponse, type NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";
import { getLocale } from "@/i18n/server";
import { dictionaries } from "@/i18n/dictionaries";
import { createTranslator } from "@/i18n/translate";
import { intlTag, type Locale } from "@/i18n/config";
import { formatNumber } from "@/i18n/format";
import { requireStaff } from "@/server/auth";
import { loadSocialData, loadLogoDataUrl, loadPhotoDataUrl } from "@/server/social-post";
import { loadShareAssets } from "@/server/share-assets";
import { rateLimit } from "@/lib/rate-limit";
import { exerciseName } from "@/lib/exercise-name";
import { displayUrl } from "@/lib/progress/share-card";
import { SOCIAL_FORMATS, accentOrGold, availableSlides, curvePath, parseSocialQuery, signed, weeksBetween } from "@/lib/social-post";

const FG = "#F5F5F5";
const MUTED = "#A0A0A0";

/**
 * Folie eines Erfolgsposts als PNG (Beitrag 4:5 oder Story 9:16). Nur mit Freigabe des Kunden und nur die
 * freigegebenen Angaben; Werte werden serverseitig berechnet, die URL enthält nur die Auswahl. Nichts wird gespeichert.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, membership, permissions } = await requireStaff();
  if (!permissions.has("progress.view") || membership.kind === "personal") return new NextResponse(null, { status: 403 });
  if (!rateLimit(`social-post:${user.id}`, 90, 60_000)) return new NextResponse(null, { status: 429 });
  const { id } = await params;
  const q = parseSocialQuery(request.nextUrl.searchParams);
  const data = await loadSocialData(id, { from: q.from, orgId: membership.organizationId });
  if (!data?.consent || data.consent.status !== "granted") return new NextResponse(null, { status: 404 });
  const slides = availableSlides(data.consent, data.availability);
  if (!slides.includes(q.slide)) return new NextResponse(null, { status: 404 });

  const locale: Locale = q.lang ?? (await getLocale());
  const t = createTranslator(dictionaries[locale]);
  const tag = intlTag(locale);
  const { width, height } = SOCIAL_FORMATS[q.f];
  const story = q.f === "story";
  const accent = accentOrGold(data.org.accent, brand.gold);
  // Name ohne Zeilenumbruch (z. B. „Lena M.“)
  const name = q.name && data.consent.display_name ? data.consent.display_name.replaceAll(" ", "\u00A0") : null;
  const weeks = weeksBetween(data.from, data.to);
  const monthYear = (d: string) => new Intl.DateTimeFormat(tag, { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  const nb = (s: string) => s.replaceAll("-", "‑");

  const before = data.photos.find((p) => p.id === q.before) ?? data.photos[0];
  const after = data.photos.find((p) => p.id === q.after) ?? data.photos[data.photos.length - 1];
  const showPhotos = data.consent.allow_photos && data.photos.length >= 2 && before && after && before.id !== after.id && (q.slide === "cover" || q.slide === "beforeAfter");
  const photoBox = q.slide === "beforeAfter"
    ? { w: 440, h: story ? 1060 : 760 }
    : { w: story ? 440 : 380, h: story ? 600 : 470 };

  const [{ fonts }, logo, beforeImg, afterImg] = await Promise.all([
    loadShareAssets(),
    loadLogoDataUrl(data.org.logoPath),
    showPhotos ? loadPhotoDataUrl(before.file_id, photoBox.w * 2, photoBox.h * 2) : Promise.resolve(null),
    showPhotos ? loadPhotoDataUrl(after.file_id, photoBox.w * 2, photoBox.h * 2) : Promise.resolve(null),
  ]);

  // Hauptkennzahl der Titelfolie: Gewichtsveränderung, sonst bester neuer Rekord, sonst Trainings
  const pr0 = data.prs[0];
  const hero = data.consent.allow_weight && data.weight.change !== null
    ? { value: signed(data.weight.change, data.weight.unit, tag), label: t("socialPost.card.weight") }
    : data.consent.allow_strength && pr0
      ? { value: `${formatNumber(pr0.weight, locale, 1)} ${data.weight.unit}`, label: exerciseName(pr0, locale) }
      : data.consent.allow_training && data.workouts > 0
        ? { value: formatNumber(data.workouts, locale), label: t("socialPost.card.workouts") }
        : null;

  const header = (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- Satori rendert nur <img>
        <img src={logo.src} height={story ? 110 : 90} width={Math.round((story ? 110 : 90) * logo.ratio)} alt="" style={{ objectFit: "contain" }} />
      ) : (
        <div style={{ fontSize: story ? 44 : 38, fontWeight: 800, color: accent, maxWidth: 760 }}>{nb(data.org.name)}</div>
      )}
      <div style={{ display: "flex", fontSize: story ? 26 : 22, letterSpacing: 6, color: accent, fontWeight: 800 }}>
        {t("socialPost.card.kicker").toLocaleUpperCase(tag)}
      </div>
    </div>
  );

  const footer = (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", borderTop: `2px solid ${accent}55`, paddingTop: 26 }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: story ? 34 : 30, fontWeight: 800 }}>{nb(t("socialPost.card.cta", { coach: data.org.name }))}</div>
        {data.org.siteUrl && <div style={{ marginTop: 8, fontSize: story ? 28 : 24, color: accent }}>{nb(displayUrl(data.org.siteUrl))}</div>}
      </div>
      {!data.org.whiteLabel && <div style={{ display: "flex", fontSize: 20, color: "#6F6F6F" }}>{nb(t("socialPost.card.madeWith"))}</div>}
    </div>
  );

  const photo = (src: string | null, label: string, date: string, w: number, h: number) => (
    <div style={{ display: "flex", flexDirection: "column", width: w }}>
      <div style={{ display: "flex", width: w, height: h, borderRadius: 28, overflow: "hidden", border: `3px solid ${accent}`, background: "#161616" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Satori rendert nur <img> */}
        {src && <img src={src} width={w} height={h} alt="" style={{ objectFit: "cover" }} />}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, fontSize: story ? 32 : 28 }}>
        <span style={{ fontWeight: 800, color: accent }}>{label.toLocaleUpperCase(tag)}</span>
        <span style={{ color: MUTED }}>{monthYear(date)}</span>
      </div>
    </div>
  );

  const title = name ? t("socialPost.card.titleName", { name }) : t("socialPost.card.titleAnon");
  let body: React.ReactNode;
  switch (q.slide) {
    case "cover":
      body = (
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          <div style={{ fontSize: story ? 92 : 76, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>{nb(title)}</div>
          {showPhotos && (
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: story ? 60 : 36 }}>
              {photo(beforeImg, t("socialPost.card.before"), before.date, photoBox.w, photoBox.h)}
              {photo(afterImg, t("socialPost.card.after"), after.date, photoBox.w, photoBox.h)}
            </div>
          )}
          {hero && (
            <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", marginTop: story ? 60 : 34, gap: 24 }}>
              <span style={{ fontSize: showPhotos ? (story ? 120 : 96) : (story ? 220 : 180), fontWeight: 800, color: accent, letterSpacing: -4, lineHeight: 1 }}>{hero.value}</span>
              <span style={{ display: "flex", flexDirection: "column", fontSize: story ? 38 : 32 }}>
                <span style={{ fontWeight: 800 }}>{nb(hero.label)}</span>
                <span style={{ color: MUTED }}>{t("socialPost.card.inWeeks", { count: weeks })}</span>
              </span>
            </div>
          )}
        </div>
      );
      break;
    case "beforeAfter":
      body = (
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between" }}>
          {photo(beforeImg, t("socialPost.card.before"), before.date, photoBox.w, photoBox.h)}
          {photo(afterImg, t("socialPost.card.after"), after.date, photoBox.w, photoBox.h)}
        </div>
      );
      break;
    case "numbers": {
      const rows: { label: string; value: string }[] = [];
      if (data.consent.allow_weight && data.weight.change !== null) rows.push({ label: t("socialPost.card.weight"), value: signed(data.weight.change, data.weight.unit, tag) });
      if (data.consent.allow_training && data.workouts > 0) rows.push({ label: t("socialPost.card.workouts"), value: formatNumber(data.workouts, locale) });
      const prs = data.consent.allow_strength ? data.prs : [];
      body = (
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          <div style={{ fontSize: story ? 64 : 56, fontWeight: 800 }}>{nb(title)}</div>
          <div style={{ fontSize: story ? 36 : 30, color: MUTED, marginTop: 8 }}>{t("socialPost.card.inWeeks", { count: weeks })}</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: story ? 70 : 44 }}>
            {rows.map((r) => (
              <div key={r.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: `2px solid ${accent}40`, padding: story ? "34px 0" : "26px 0" }}>
                <span style={{ fontSize: story ? 42 : 36, color: "#D0D0D0" }}>{nb(r.label)}</span>
                <span style={{ fontSize: story ? 96 : 80, fontWeight: 800, color: accent, letterSpacing: -2 }}>{r.value}</span>
              </div>
            ))}
            {prs.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", marginTop: story ? 56 : 36 }}>
                <div style={{ fontSize: story ? 30 : 26, letterSpacing: 5, color: accent, fontWeight: 800 }}>{t("socialPost.card.strength").toLocaleUpperCase(tag)}</div>
                {prs.map((p) => (
                  <div key={p.exerciseId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: story ? "22px 0" : "16px 0" }}>
                    <span style={{ fontSize: story ? 40 : 34, maxWidth: 640 }}>{nb(exerciseName(p, locale))}</span>
                    <span style={{ fontSize: story ? 56 : 48, fontWeight: 800 }}>
                      {`${formatNumber(p.weight, locale, 1)} ${data.weight.unit}${p.reps && p.reps > 1 ? ` × ${p.reps}` : ""}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
      break;
    }
    case "curve": {
      const cw = 920, ch = story ? 760 : 520;
      const path = curvePath(data.weight.points, cw, ch, 24);
      const first = data.weight.points[0];
      const last = data.weight.points[data.weight.points.length - 1];
      body = (
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          <div style={{ fontSize: story ? 40 : 34, color: MUTED }}>{t("socialPost.card.curve")}</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 20, marginTop: 6 }}>
            <span style={{ fontSize: story ? 150 : 120, fontWeight: 800, color: accent, letterSpacing: -4 }}>{signed(data.weight.change ?? 0, data.weight.unit, tag)}</span>
            <span style={{ fontSize: story ? 38 : 32 }}>{t("socialPost.card.inWeeks", { count: weeks })}</span>
          </div>
          {path && (
            <svg width={cw} height={ch} viewBox={`0 0 ${cw} ${ch}`} style={{ marginTop: story ? 50 : 30 }}>
              <defs>
                <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accent} stopOpacity="0.35" />
                  <stop offset="100%" stopColor={accent} stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={path.area} fill="url(#fill)" />
              <path d={path.line} fill="none" stroke={accent} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={path.first[0]} cy={path.first[1]} r="14" fill="#080808" stroke={accent} strokeWidth="6" />
              <circle cx={path.last[0]} cy={path.last[1]} r="16" fill={accent} />
            </svg>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 18, fontSize: story ? 32 : 28, color: MUTED }}>
            <span>{first ? `${monthYear(first.date)} · ${formatNumber(first.value, locale, 1)} ${data.weight.unit}` : ""}</span>
            <span style={{ color: FG, fontWeight: 800 }}>{last ? `${monthYear(last.date)} · ${formatNumber(last.value, locale, 1)} ${data.weight.unit}` : ""}</span>
          </div>
        </div>
      );
      break;
    }
    case "quote":
      body = (
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          <div style={{ fontSize: story ? 260 : 220, lineHeight: 0.8, color: accent, fontWeight: 800 }}>“</div>
          <div style={{ fontSize: (data.consent.quote?.length ?? 0) > 160 ? (story ? 54 : 46) : (story ? 70 : 60), fontWeight: 800, lineHeight: 1.25 }}>{data.consent.quote}</div>
          <div style={{ marginTop: 40, fontSize: story ? 40 : 34, color: accent }}>{`— ${name ?? t("socialPost.card.quoteAnon")}`}</div>
        </div>
      );
      break;
  }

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
