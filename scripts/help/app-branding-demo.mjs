// Fiktives Coach-Branding für Hilfe-Screenshots und Funktionsvideos (nur lokal): Logo, App-Icon, Name, Farbe, Domain.
import { randomUUID } from "node:crypto";
import sharp from "sharp";

const ACCENT = "#FF6B35";
const NAME = "PEAK Coaching";

const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200" viewBox="0 0 600 200">
  <polygon points="20,170 85,40 150,170" fill="${ACCENT}"/><polygon points="70,170 115,95 160,170" fill="#ffffff" opacity="0.85"/>
  <text x="180" y="122" font-family="Inter, Arial, sans-serif" font-size="78" font-weight="800" fill="#ffffff" letter-spacing="4">PEAK</text>
  <text x="184" y="165" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="500" fill="${ACCENT}" letter-spacing="9">COACHING</text>
</svg>`;
const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#111111"/>
  <polygon points="96,380 216,140 336,380" fill="${ACCENT}"/><polygon points="196,380 286,220 416,380" fill="#ffffff" opacity="0.9"/>
</svg>`;

/** Branding der Demo-Organisation setzen (Bilder im Bucket site-assets, Schalter für eigene Domains an). */
export async function seedAppBranding(admin, { org, domain = "app.peak-coaching.de" }) {
  const logo = await sharp(Buffer.from(logoSvg)).webp({ quality: 90 }).toBuffer();
  const square = await sharp(Buffer.from(iconSvg)).png().toBuffer();
  const base = `${org}/appicon-${randomUUID()}`;
  const logoPath = `${org}/logo-${randomUUID()}.webp`;
  const inner = await sharp(square).resize(410, 410).toBuffer();
  const files = [
    [`${base}-180.png`, await sharp(square).resize(180, 180).png().toBuffer()],
    [`${base}-192.png`, await sharp(square).resize(192, 192).png().toBuffer()],
    [`${base}-512.png`, square],
    [`${base}-maskable-512.png`, await sharp({ create: { width: 512, height: 512, channels: 3, background: "#111111" } }).composite([{ input: inner, gravity: "center" }]).png().toBuffer()],
  ];
  for (const [p, data] of files) {
    const { error } = await admin.storage.from("site-assets").upload(p, data, { contentType: "image/png", upsert: true });
    if (error) throw error;
  }
  const { error: le } = await admin.storage.from("site-assets").upload(logoPath, logo, { contentType: "image/webp", upsert: true });
  if (le) throw le;
  await admin.from("feature_flags").update({ enabled: true }).eq("key", "module.custom_domains");
  const { error } = await admin.from("organizations")
    .update({ app_name: NAME, accent_color: ACCENT, logo_path: logoPath, app_icon_path: base, custom_domain: domain, custom_domain_verified_at: null }).eq("id", org);
  if (error) throw error;
}

/** Für den Videoablauf: Name und Farbe leeren, damit sie im Clip eingetragen werden (Logo/Icon bleiben). */
export async function resetAppBrandingFields(admin, org) {
  await admin.from("organizations").update({ app_name: null, accent_color: null }).eq("id", org);
}

/** Ausgangszustand ohne Branding (für andere Screenshots, die das Produktlogo zeigen sollen). */
export async function clearAppBranding(admin, org) {
  await admin.from("organizations").update({ app_name: null, accent_color: null, logo_path: null, app_icon_path: null, custom_domain: null }).eq("id", org);
}

export const DEMO_BRAND = { name: NAME, accent: ACCENT };
