// Erzeugt die gebrandeten Auth-E-Mail-Vorlagen (Supabase Auth) für „A-I-1 by VYRON“ in supabase/templates/
// und überträgt sie optional in das Cloud-Projekt (Management API).
//   node scripts/auth-email-templates.mjs                 → nur Dateien schreiben
//   node scripts/auth-email-templates.mjs --apply         → zusätzlich in Supabase Cloud setzen
//      benötigt SUPABASE_MGMT_TOKEN (sbp_…) und SUPABASE_REF
// Inhalte: keine sensiblen Daten im Betreff, nur generische Texte. Platzhalter ({{ .ConfirmationURL }} usw.)
// bleiben die Standard-Platzhalter von Supabase Auth – die Funktion der Links ändert sich nicht.
import { mkdir, writeFile } from "node:fs/promises";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://coachwerk.vyronshop.de";
const PRODUCT = "A-I-1 by VYRON";
const CLAIM = "ONE BRAND. ONE VISION. ONE SYSTEM.";
const GOLD = "#CFAE5A";

function layout(title, body) {
  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>${title}</title></head>
<body style="margin:0;padding:0;background:#080808;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#080808;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:Arial,Helvetica,sans-serif;color:#F5F5F5;">
<tr><td align="center" style="padding:8px 0 24px;"><img src="${SITE}/branding/email-header-560.png" width="280" height="94" alt="${PRODUCT}" style="display:block;border:0;width:280px;height:94px;"></td></tr>
<tr><td style="background:#121212;border:1px solid #2A2A2A;border-radius:12px;padding:28px 28px 24px;">
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#F5F5F5;">${title}</h1>
${body}
</td></tr>
<tr><td align="center" style="padding:24px 8px 0;font-size:11px;letter-spacing:3px;color:${GOLD};">${CLAIM}</td></tr>
<tr><td align="center" style="padding:8px 8px 0;font-size:12px;line-height:1.5;color:#8A8A8A;">${PRODUCT} · All-in-One Coaching Platform<br>Diese E-Mail wurde automatisch versendet. Bitte antworte nicht darauf.</td></tr>
</table></td></tr></table></body></html>
`;
}
const p = (t) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#D0D0D0;">${t}</p>`;
const button = (label, href = "{{ .ConfirmationURL }}") =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px;"><tr><td style="background:${GOLD};border-radius:8px;"><a href="${href}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:bold;color:#080808;text-decoration:none;">${label}</a></td></tr></table>`;
const fallback = p(`Falls der Button nicht funktioniert, kopiere diesen Link in deinen Browser:<br><a href="{{ .ConfirmationURL }}" style="color:${GOLD};word-break:break-all;">{{ .ConfirmationURL }}</a>`);
const ignore = p("Wenn du das nicht angefordert hast, kannst du diese E-Mail ignorieren.");

const templates = {
  confirmation: {
    subject: `Bestätige deine E-Mail-Adresse – ${PRODUCT}`,
    html: layout("Bestätige deine E-Mail-Adresse", p(`Willkommen bei ${PRODUCT}. Bitte bestätige deine E-Mail-Adresse, um die Registrierung abzuschließen.`) + button("E-Mail-Adresse bestätigen") + fallback + ignore),
  },
  recovery: {
    subject: `Passwort zurücksetzen – ${PRODUCT}`,
    html: layout("Passwort zurücksetzen", p("Wir haben eine Anfrage zum Zurücksetzen deines Passworts erhalten. Über den folgenden Button legst du ein neues Passwort fest.") + button("Neues Passwort festlegen") + fallback + ignore),
  },
  invite: {
    subject: `Deine Einladung zu ${PRODUCT}`,
    html: layout("Du wurdest eingeladen", p(`Du wurdest eingeladen, ein Konto bei ${PRODUCT} zu erstellen.`) + button("Einladung annehmen") + fallback + ignore),
  },
  magic_link: {
    subject: `Dein Anmeldelink – ${PRODUCT}`,
    html: layout("Dein Anmeldelink", p("Über den folgenden Button meldest du dich an. Der Link ist nur kurz gültig und kann nur einmal verwendet werden.") + button("Jetzt anmelden") + fallback + ignore),
  },
  email_change: {
    subject: `Bestätige deine neue E-Mail-Adresse – ${PRODUCT}`,
    html: layout("Neue E-Mail-Adresse bestätigen", p("Bitte bestätige {{ .NewEmail }} als neue E-Mail-Adresse für dein Konto.") + button("Neue E-Mail-Adresse bestätigen") + fallback + ignore),
  },
  reauthentication: {
    subject: `Dein Bestätigungscode – ${PRODUCT}`,
    html: layout("Dein Bestätigungscode", p("Mit diesem Code bestätigst du deine Identität. Er ist nur kurz gültig.") + `<p style="margin:8px 0 18px;font-size:28px;letter-spacing:6px;font-weight:bold;color:${GOLD};">{{ .Token }}</p>` + ignore),
  },
};

await mkdir("supabase/templates", { recursive: true });
for (const [key, t] of Object.entries(templates)) await writeFile(`supabase/templates/${key}.html`, t.html);
console.log(`Vorlagen geschrieben: ${Object.keys(templates).join(", ")}`);

if (process.argv.includes("--apply")) {
  const token = process.env.SUPABASE_MGMT_TOKEN, ref = process.env.SUPABASE_REF;
  if (!token || !ref) throw new Error("SUPABASE_MGMT_TOKEN und SUPABASE_REF setzen");
  const body = { smtp_sender_name: PRODUCT };
  for (const [key, t] of Object.entries(templates)) {
    body[`mailer_subjects_${key}`] = t.subject;
    body[`mailer_templates_${key}_content`] = t.html;
  }
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
    method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  console.log(`Supabase Auth: HTTP ${res.status}`);
  if (!res.ok) { console.error(await res.text()); process.exit(1); }
}
