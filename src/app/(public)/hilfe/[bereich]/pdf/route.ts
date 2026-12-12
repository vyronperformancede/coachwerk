import { readFile } from "node:fs/promises";
import path from "node:path";
import { brand } from "@/config/brand";
import { getLocale } from "@/i18n/server";
import { isHelpArea } from "@/content/help";
import { canSeeHelpArea } from "@/server/help";

const NAMES = { "selbst-tracker": { de: "Selbst-Tracker", en: "Self-tracker", tr: "Kendi-takibi" }, coach: { de: "Coach", en: "Coach", tr: "Koc" }, admin: { de: "Admin", en: "Admin", tr: "Yonetici" } } as const;

/**
 * Bedienungsanleitung eines Bereichs als PDF in der aktuellen Sprache.
 * Die Dateien entstehen mit `pnpm help:pdf` aus /hilfe-druck/<bereich> und liegen in assets/help-pdf/
 * (nicht unter public/, damit die Admin-Anleitung nur Super-Admins mit 2FA erhalten).
 */
export async function GET(_req: Request, { params }: RouteContext<"/hilfe/[bereich]/pdf">) {
  const { bereich } = await params;
  if (!isHelpArea(bereich) || !(await canSeeHelpArea(bereich))) return new Response("Not found", { status: 404 });
  const locale = await getLocale();
  let file: Buffer;
  try {
    file = await readFile(path.join(process.cwd(), "assets", "help-pdf", `${bereich}-${locale}.pdf`));
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const name = `${brand.shortName}-${NAMES[bereich][locale]}-${locale}.pdf`;
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": bereich === "admin" ? "private, no-store" : "public, max-age=3600",
      Vary: "Cookie",
    },
  });
}
