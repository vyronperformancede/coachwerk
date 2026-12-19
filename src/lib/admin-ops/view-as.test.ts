import { describe, expect, it } from "vitest";
import { viewAsPlanKey, viewAsRoleOfSlug } from "./view-as";

describe("viewAsRoleOfSlug", () => {
  it("erkennt die Test-Bereiche", () => {
    expect(viewAsRoleOfSlug("av-coach-0123456789ab")).toBe("coach");
    expect(viewAsRoleOfSlug("av-client-0123456789ab")).toBe("client");
    expect(viewAsRoleOfSlug("av-self-0123456789ab")).toBe("self");
  });
  it("ignoriert normale Organisationen", () => {
    expect(viewAsRoleOfSlug("demo-coaching-a-i-1")).toBeNull();
    expect(viewAsRoleOfSlug("av-coach-xyz")).toBeNull();
    expect(viewAsRoleOfSlug("p-0123456789ab")).toBeNull();
    expect(viewAsRoleOfSlug(null)).toBeNull();
  });
});

describe("viewAsPlanKey", () => {
  it("leitet die Auswahl aus dem Abo ab", () => {
    expect(viewAsPlanKey("trialing", "business")).toBe("trial");
    expect(viewAsPlanKey("active", "starter")).toBe("starter");
    expect(viewAsPlanKey("canceled", "starter")).toBe("none");
    expect(viewAsPlanKey(null, null)).toBe("none");
  });
});
