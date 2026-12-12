import { describe, expect, it } from "vitest";
import { reviewDisplayName } from "./marketplace";

describe("reviewDisplayName", () => {
  it("Vorname und Initial des Nachnamens", () => {
    expect(reviewDisplayName("Erika Mustermann")).toBe("Erika M.");
    expect(reviewDisplayName("  Anna Maria Schmidt ")).toBe("Anna M.");
  });
  it("nur Vorname oder leer", () => {
    expect(reviewDisplayName("Jonas")).toBe("Jonas");
    expect(reviewDisplayName("")).toBeNull();
    expect(reviewDisplayName(null)).toBeNull();
  });
});
