import { describe, expect, it } from "vitest";
import { renderEmail, textToEmailHtml } from "./email-layout";

describe("email-layout", () => {
  it("maskiert HTML und macht URL-Zeilen zu Buttons", () => {
    const html = textToEmailHtml("Hallo <b>Max</b>,\n\nLink:\nhttps://example.com/a?x=1&y=2\n\nGruß", "Link öffnen");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;b&gt;Max&lt;/b&gt;");
    expect(html).toContain('href="https://example.com/a?x=1&amp;y=2"');
    expect(html).toContain("Link öffnen");
  });
  it("ist dunkel und darkmode-fest", () => {
    const html = renderEmail({ lang: "de", title: "T<i>", bodyHtml: "<p>x</p>", product: "P", claim: "C", tagline: "G", footer: "F", siteUrl: "https://s.de" });
    expect(html).toContain('name="color-scheme" content="dark"');
    expect(html).toContain("background-image:linear-gradient(#080808,#080808)");
    expect(html).toContain("u + .body .gmail-difference");
    expect(html).toContain("T&lt;i&gt;");
    expect(html).toContain("https://s.de/branding/email-header-560.png");
  });
});
