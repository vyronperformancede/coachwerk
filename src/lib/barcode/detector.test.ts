import { readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { pickProductCode, ZXING_WASM_PATH } from "./detector";

describe("barcode detector", () => {
  it("selbst gehostete WASM-Datei entspricht der installierten zxing-wasm-Version", () => {
    // zxing-wasm ist eine Abhängigkeit von barcode-detector; Paketordner über den realen Pfad finden
    const bdDir = realpathSync(join(process.cwd(), "node_modules/barcode-detector"));
    const pkgDir = join(dirname(bdDir), "zxing-wasm");
    const version = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")).version as string;
    expect(ZXING_WASM_PATH).toContain(version);
    const shipped = readFileSync(join(process.cwd(), "public", ZXING_WASM_PATH));
    expect(shipped.equals(readFileSync(join(pkgDir, "dist/reader/zxing_reader.wasm")))).toBe(true);
  });

  it("nimmt nur EAN/UPC-Ziffern", () => {
    expect(pickProductCode([{ rawValue: "https://x" }, { rawValue: "4008400402222" }])).toBe("4008400402222");
    expect(pickProductCode([{ rawValue: "12345" }])).toBeNull();
  });
});
