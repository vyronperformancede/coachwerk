import { describe, expect, it } from "vitest";
import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { MEDIAPIPE_BASE, MEDIAPIPE_VERSION, POSE_MODEL_PATH } from "./landmarker";

describe("self-hosted MediaPipe files", () => {
  it("match the installed @mediapipe/tasks-vision version", () => {
    // Paketordner über einen exportierten Unterpfad finden (package.json selbst ist nicht exportiert)
    const require = createRequire(import.meta.url);
    const pkgDir = dirname(dirname(require.resolve("@mediapipe/tasks-vision/vision_wasm_internal.wasm")));
    expect(JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")).version).toBe(MEDIAPIPE_VERSION);
    for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) {
      const shipped = readFileSync(join("public", MEDIAPIPE_BASE, f));
      expect(shipped.equals(readFileSync(join(pkgDir, "wasm", f))), f).toBe(true);
    }
    expect(statSync(join("public", POSE_MODEL_PATH)).size).toBeGreaterThan(1_000_000);
  });
});
