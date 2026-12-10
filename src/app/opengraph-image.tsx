import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";
import { de } from "@/i18n/messages/de";

export const alt = brand.productName;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Open-Graph-Bild (Schwarz-Gold, ohne Fotos oder Nutzerzahlen). */
export default function OpengraphImage() {
  const title = de.marketing.heroTitle.replace("{product}", brand.productName);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "#080808", color: "#F5F5F5" }}>
        <div style={{ fontSize: 28, letterSpacing: 8, color: "#CFAE5A", textTransform: "uppercase" }}>{brand.productName}</div>
        <div style={{ marginTop: 28, fontSize: 64, fontWeight: 700, lineHeight: 1.15, maxWidth: 1000 }}>{title}</div>
        <div style={{ marginTop: 36, width: 120, height: 4, background: "#CFAE5A" }} />
        <div style={{ marginTop: 24, fontSize: 26, color: "#A0A0A0" }}>by VYRON</div>
      </div>
    ),
    size,
  );
}
