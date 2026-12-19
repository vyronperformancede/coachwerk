import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { fetchPublicHtml } from "./safe-fetch";

const pub = async () => [{ address: "93.184.216.34" }];
const html = (body: string, status = 200, headers: Record<string, string> = { "content-type": "text/html; charset=utf-8" }) => new Response(body, { status, headers });

describe("Rezept-Import: sicherer Abruf", () => {
  it("lädt öffentliche Seiten und folgt Weiterleitungen", async () => {
    const f = vi.fn().mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: "/rezept" } })).mockResolvedValueOnce(html("<p>ok</p>"));
    expect(await fetchPublicHtml("https://example.com/a", { fetchImpl: f, lookup: pub })).toEqual({ ok: true, html: "<p>ok</p>", url: "https://example.com/rezept" });
  });
  it("blockiert http, private Adressen und Weiterleitungen dorthin", async () => {
    const f = vi.fn();
    expect(await fetchPublicHtml("http://example.com", { fetchImpl: f, lookup: pub })).toMatchObject({ ok: false, error: "blocked" });
    expect(await fetchPublicHtml("https://intern.example", { fetchImpl: f, lookup: async () => [{ address: "10.0.0.5" }] })).toMatchObject({ ok: false, error: "blocked" });
    expect(await fetchPublicHtml("https://127.0.0.1/", { fetchImpl: f, lookup: pub })).toMatchObject({ ok: false, error: "blocked" });
    expect(f).not.toHaveBeenCalled();
    const r = vi.fn().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://169.254.169.254/latest" } }));
    expect(await fetchPublicHtml("https://example.com", { fetchImpl: r, lookup: pub })).toMatchObject({ ok: false, error: "blocked" });
  });
  it("lehnt Nicht-HTML ab", async () => {
    const f = vi.fn().mockResolvedValue(html("{}", 200, { "content-type": "application/json" }));
    expect(await fetchPublicHtml("https://example.com", { fetchImpl: f, lookup: pub })).toMatchObject({ ok: false, error: "notHtml" });
  });
});
