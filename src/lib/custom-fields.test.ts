import { describe, expect, it } from "vitest";
import { customFieldKey, parseCustomValue } from "./custom-fields";

describe("custom fields", () => {
  it("bildet gültige Schlüssel", () => {
    expect(customFieldKey("Größe Schuhe")).toBe("grosse_schuhe");
    expect(customFieldKey("1. Ziel")).toBe("f_1_ziel");
    expect(customFieldKey("!!!")).toBe("feld");
  });
  it("prüft Werte nach Typ", () => {
    expect(parseCustomValue("number", [], "3,5")).toEqual({ ok: true, value: 3.5 });
    expect(parseCustomValue("number", [], "abc")).toEqual({ ok: false });
    expect(parseCustomValue("date", [], "2026-02-30")).toEqual({ ok: false });
    expect(parseCustomValue("date", [], "2026-02-28")).toEqual({ ok: true, value: "2026-02-28" });
    expect(parseCustomValue("date", [], "30.02.2026")).toEqual({ ok: false });
    expect(parseCustomValue("select", ["A", "B"], "C")).toEqual({ ok: false });
    expect(parseCustomValue("select", ["A", "B"], "B")).toEqual({ ok: true, value: "B" });
    expect(parseCustomValue("boolean", [], "on")).toEqual({ ok: true, value: true });
    expect(parseCustomValue("text", [], "")).toEqual({ ok: true, value: null });
  });
});
