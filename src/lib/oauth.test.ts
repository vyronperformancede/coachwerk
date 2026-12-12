import { describe, expect, it } from "vitest";
import { isOAuthProvider, oauthStartHref, parseProviders } from "./oauth";

describe("oauth helpers", () => {
  it("erkennt nur bekannte Anbieter", () => {
    expect(isOAuthProvider("google")).toBe(true);
    expect(isOAuthProvider("apple")).toBe(true);
    expect(isOAuthProvider("github")).toBe(false);
    expect(isOAuthProvider(undefined)).toBe(false);
  });
  it("liest RPC-Antwort robust und in fester Reihenfolge", () => {
    expect(parseProviders(["apple", "google", "x"])).toEqual(["google", "apple"]);
    expect(parseProviders(null)).toEqual([]);
  });
  it("baut den Start-Link", () => {
    expect(oauthStartHref("google")).toBe("/auth/oauth/google");
    expect(oauthStartHref("apple", { next: "/einladung/abc", accountType: "self" })).toBe("/auth/oauth/apple?next=%2Feinladung%2Fabc&art=self");
  });
});
