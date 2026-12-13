import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

export type ShareFont = { name: string; data: Buffer; weight: 400 | 800; style: "normal" };

/** Logo und Schrift für teilbare Bilder einmal je Server-Instanz laden (Logo aus dem Branding-Paket, unverändert). */
let assets: Promise<{ logo: string; fonts: ShareFont[] }> | null = null;
export function loadShareAssets() {
  assets ??= (async () => {
    const root = process.cwd();
    const [logo, ...fonts] = await Promise.all([
      readFile(path.join(root, "assets/brand/ai1/header-horizontal.png")),
      ...(["latin-400", "latin-ext-400", "latin-800", "latin-ext-800"] as const).map((f) => readFile(path.join(root, `assets/fonts/inter-${f}-normal.woff`))),
    ]);
    return {
      logo: `data:image/png;base64,${logo.toString("base64")}`,
      // Getrennte Familiennamen, sonst fällt z. B. das türkische „İ“ auf eine Ersatzschrift zurück
      fonts: fonts.map((data, i) => ({ name: i % 2 ? "InterExt" : "Inter", data, weight: (i < 2 ? 400 : 800) as 400 | 800, style: "normal" as const })),
    };
  })();
  assets.catch(() => { assets = null; });
  return assets;
}
