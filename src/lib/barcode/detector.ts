/**
 * Barcode-Erkennung für alle Geräte: nutzt den eingebauten BarcodeDetector (Chrome/Android), sonst die freie
 * ZXing-WebAssembly-Variante (MIT, Paket "barcode-detector") – z. B. auf iPhone/Safari und Firefox.
 * Die WASM-Datei liegt selbst gehostet unter /vendor/zxing (kein CDN, keine Drittanbieter-Anfrage).
 */
export const ZXING_WASM_PATH = "/vendor/zxing/zxing_reader-3.1.9.wasm";

export type BarcodeFormatName = "ean_13" | "ean_8" | "upc_a" | "upc_e" | "qr_code";
export interface BarcodeReader { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> }
type NativeCtor = (new (opts: { formats: string[] }) => BarcodeReader) & { getSupportedFormats?: () => Promise<string[]> };

async function nativeReader(formats: BarcodeFormatName[]): Promise<BarcodeReader | null> {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: NativeCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    const supported = (await Ctor.getSupportedFormats?.()) ?? formats;
    const usable = formats.filter((f) => supported.includes(f));
    return usable.length ? new Ctor({ formats: usable }) : null;
  } catch {
    return null;
  }
}

let prepared = false;

/** Liefert einen Barcode-Leser oder null, wenn weder nativ noch per WebAssembly möglich. */
export async function createBarcodeReader(formats: BarcodeFormatName[]): Promise<BarcodeReader | null> {
  const native = await nativeReader(formats);
  if (native) return native;
  if (typeof WebAssembly === "undefined") return null;
  try {
    const mod = await import("barcode-detector/ponyfill");
    if (!prepared) {
      mod.prepareZXingModule({
        overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? ZXING_WASM_PATH : prefix + path) },
      });
      prepared = true;
    }
    return new mod.BarcodeDetector({ formats });
  } catch {
    return null;
  }
}

/** Nur Ziffern-Codes (EAN/UPC) mit 6–14 Stellen. */
export function pickProductCode(codes: { rawValue: string }[]): string | null {
  return codes.find((c) => /^[0-9]{6,14}$/.test(c.rawValue))?.rawValue ?? null;
}
