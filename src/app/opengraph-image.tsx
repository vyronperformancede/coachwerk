import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";
import { de } from "@/i18n/messages/de";

export const alt = brand.productName;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Open-Graph-Bild (Schwarz-Gold, CI-Logo A-I-1 by VYRON, ohne Fotos oder Nutzerzahlen). */
export default async function OpengraphImage() {
  // Geschützte Bindestriche, damit „A-I-1“ nicht umbricht
  const title = de.marketing.heroTitle.replace("{product}", brand.productName.replaceAll("-", "\u2011"));
  const mark = await readFile(path.join(process.cwd(), "assets/brand/og-logo.png"));
  const markSrc = `data:image/png;base64,${mark.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", padding: 80, background: "#080808", color: "#F5F5F5" }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ fontSize: 30, letterSpacing: 8, color: "#CFAE5A", textTransform: "uppercase" }}>{brand.productName}</div>
          <div style={{ marginTop: 28, fontSize: 56, fontWeight: 700, lineHeight: 1.15, maxWidth: 620 }}>{title}</div>
          <div style={{ marginTop: 36, width: 120, height: 4, background: "#CFAE5A" }} />
          <div style={{ marginTop: 24, fontSize: 26, color: "#A0A0A0" }}>{brand.claim}</div>
        </div>
        <img src={markSrc} width={380} height={380} alt="" style={{ marginLeft: 24 }} />
      </div>
    ),
    size,
  );
}
