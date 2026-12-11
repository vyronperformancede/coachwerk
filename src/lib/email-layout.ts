/**
 * Gemeinsames HTML-Layout aller E-Mails (Supabase-Auth-Vorlagen und App-Mails) im Schwarz-Gold-Design.
 *
 * Robust gegen Darkmode-Umfärbungen der Mailprogramme:
 * - color-scheme „dark“: Apple Mail / iOS Mail lassen die Mail unverändert.
 * - Flächen zusätzlich als background-image (linear-gradient): Gmail (v. a. iOS) invertiert Hintergrundbilder nicht,
 *   der schwarze Hintergrund bleibt also schwarz und das (transparente) Logo steht weiter auf Schwarz.
 * - Texte in „gmail-screen“/„gmail-difference“-Spans: hebt Gmails Textinvertierung wieder auf (u + .body nur in Gmail).
 * - Der Button ist dunkel mit Goldrahmen und Goldschrift (gleiche Techniken), statt einer goldenen Fläche mit
 *   dunkler Schrift, die Gmail unlesbar umfärben könnte.
 * Keine Pfad-Aliase und keine Server-Abhängigkeiten: wird auch von scripts/auth-email-templates.mjs importiert.
 */
export const EMAIL_COLORS = { bg: "#080808", card: "#121212", line: "#2A2A2A", text: "#F5F5F5", text2: "#D0D0D0", muted: "#8A8A8A", gold: "#CFAE5A" } as const;
const C = EMAIL_COLORS;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Fläche, die Gmail im Darkmode nicht umfärbt */
const fill = (color: string) => `background-color:${color};background-image:linear-gradient(${color},${color});`;
/** Text, dessen Farbe in Gmail erhalten bleibt */
export const keep = (html: string) => `<span class="gmail-screen"><span class="gmail-difference">${html}</span></span>`;

export const paragraph = (html: string) =>
  `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${C.text2};">${keep(html)}</p>`;

export const link = (href: string, label = href) =>
  `<a href="${href}" style="color:${C.gold};text-decoration:underline;word-break:break-all;">${keep(label)}</a>`;

export function button(label: string, href: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 18px;"><tr>`
    + `<td bgcolor="${C.gold}" style="${fill(C.gold)}border-radius:9px;padding:1px;">`
    + `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${C.bg}" style="${fill(C.bg)}border-radius:8px;">`
    + `<a href="${href}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:bold;color:${C.gold};text-decoration:none;">${keep(label)}</a>`
    + `</td></tr></table></td></tr></table>`;
}

export function renderEmail(opts: {
  lang: "de" | "en" | "tr"; title: string; bodyHtml: string; product: string; claim: string; tagline: string;
  footer: string; siteUrl: string;
}): string {
  const { lang, title, bodyHtml, product, claim, tagline, footer, siteUrl } = opts;
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${escapeHtml(title)}</title>
<style>
:root { color-scheme: dark; supported-color-schemes: dark; }
u + .body .gmail-screen { background:#000000; mix-blend-mode:screen; }
u + .body .gmail-difference { background:#000000; mix-blend-mode:difference; }
</style></head>
<body class="body" bgcolor="${C.bg}" style="margin:0;padding:0;${fill(C.bg)}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="${fill(C.bg)}">
<tr><td align="center" bgcolor="${C.bg}" style="padding:32px 16px;${fill(C.bg)}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:Arial,Helvetica,sans-serif;">
<tr><td align="center" style="padding:8px 0 24px;"><img src="${siteUrl}/branding/email-header-560.png" width="280" height="94" alt="${escapeHtml(product)}" style="display:block;border:0;width:280px;height:94px;"></td></tr>
<tr><td bgcolor="${C.line}" style="${fill(C.line)}border-radius:13px;padding:1px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${C.card}" style="${fill(C.card)}border-radius:12px;padding:28px 28px 24px;">
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:${C.text};">${keep(escapeHtml(title))}</h1>
${bodyHtml}
</td></tr></table></td></tr>
<tr><td align="center" style="padding:24px 8px 0;font-size:11px;letter-spacing:3px;color:${C.gold};">${keep(escapeHtml(claim))}</td></tr>
<tr><td align="center" style="padding:8px 8px 0;font-size:12px;line-height:1.5;color:${C.muted};">${keep(`${escapeHtml(product)} · ${escapeHtml(tagline)}<br>${escapeHtml(footer)}`)}</td></tr>
</table></td></tr></table></body></html>
`;
}

/**
 * Wandelt den Klartext einer App-Mail (Ausgang) in HTML-Absätze um: HTML wird maskiert, Leerzeilen trennen Absätze,
 * eine URL allein in einer Zeile wird zum Button, sonstige URLs zu Links.
 */
export function textToEmailHtml(text: string, buttonLabel: string): string {
  const url = /(https?:\/\/[^\s<]+)/g;
  return text.trim().split(/\n{2,}/).map((block) => {
    const lines = block.split("\n");
    const parts: string[] = [];
    let buf: string[] = [];
    const flush = () => { if (buf.length) parts.push(paragraph(buf.join("<br>"))); buf = []; };
    for (const line of lines) {
      const trimmed = line.trim();
      if (/^https?:\/\/\S+$/.test(trimmed)) { flush(); const href = escapeHtml(trimmed); parts.push(button(escapeHtml(buttonLabel), href) + paragraph(link(href))); }
      else buf.push(escapeHtml(line).replace(url, (m) => link(m)));
    }
    flush();
    return parts.join("\n");
  }).join("\n");
}
