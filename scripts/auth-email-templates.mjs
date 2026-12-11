// Erzeugt die gebrandeten Auth-E-Mail-Vorlagen (Supabase Auth) für „A-I-1 by VYRON“ in supabase/templates/
// und überträgt sie optional in das Cloud-Projekt (Management API).
//   node scripts/auth-email-templates.mjs                 → nur Dateien schreiben
//   node scripts/auth-email-templates.mjs --apply         → zusätzlich in Supabase Cloud setzen
//      benötigt SUPABASE_MGMT_TOKEN (sbp_…) und SUPABASE_REF
// Inhalte: keine sensiblen Daten im Betreff, nur generische Texte. Platzhalter ({{ .ConfirmationURL }} usw.)
// bleiben die Standard-Platzhalter von Supabase Auth – die Funktion der Links ändert sich nicht.
import { mkdir, writeFile } from "node:fs/promises";
// Gemeinsames Layout mit den App-Mails (Node führt TypeScript per Type-Stripping direkt aus)
import { renderEmail, paragraph, button, link } from "../src/lib/email-layout.ts";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://coachwerk.vyronshop.de";
const PRODUCT = "A-I-1 by VYRON";
const URL = "{{ .ConfirmationURL }}";
const layout = (title, bodyHtml) => renderEmail({
  lang: "de", title, bodyHtml, product: PRODUCT, claim: "ONE BRAND. ONE VISION. ONE SYSTEM.", tagline: "All-in-One Coaching Platform",
  footer: "Diese E-Mail wurde automatisch versendet. Bitte antworte nicht darauf.", siteUrl: SITE,
});
const p = paragraph;
const fallback = p(`Falls der Button nicht funktioniert, kopiere diesen Link in deinen Browser:<br>${link(URL)}`);
const ignore = p("Wenn du das nicht angefordert hast, kannst du diese E-Mail ignorieren.");

const templates = {
  confirmation: {
    subject: `Bestätige deine E-Mail-Adresse – ${PRODUCT}`,
    html: layout("Bestätige deine E-Mail-Adresse", p(`Willkommen bei ${PRODUCT}. Bitte bestätige deine E-Mail-Adresse, um die Registrierung abzuschließen.`) + button("E-Mail-Adresse bestätigen", URL) + fallback + ignore),
  },
  recovery: {
    subject: `Passwort zurücksetzen – ${PRODUCT}`,
    html: layout("Passwort zurücksetzen", p("Wir haben eine Anfrage zum Zurücksetzen deines Passworts erhalten. Über den folgenden Button legst du ein neues Passwort fest.") + button("Neues Passwort festlegen", URL) + fallback + ignore),
  },
  invite: {
    subject: `Deine Einladung zu ${PRODUCT}`,
    html: layout("Du wurdest eingeladen", p(`Du wurdest eingeladen, ein Konto bei ${PRODUCT} zu erstellen.`) + button("Einladung annehmen", URL) + fallback + ignore),
  },
  magic_link: {
    subject: `Dein Anmeldelink – ${PRODUCT}`,
    html: layout("Dein Anmeldelink", p("Über den folgenden Button meldest du dich an. Der Link ist nur kurz gültig und kann nur einmal verwendet werden.") + button("Jetzt anmelden", URL) + fallback + ignore),
  },
  email_change: {
    subject: `Bestätige deine neue E-Mail-Adresse – ${PRODUCT}`,
    html: layout("Neue E-Mail-Adresse bestätigen", p("Bitte bestätige {{ .NewEmail }} als neue E-Mail-Adresse für dein Konto.") + button("Neue E-Mail-Adresse bestätigen", URL) + fallback + ignore),
  },
  reauthentication: {
    subject: `Dein Bestätigungscode – ${PRODUCT}`,
    html: layout("Dein Bestätigungscode", p("Mit diesem Code bestätigst du deine Identität. Er ist nur kurz gültig.") + `<p style="margin:8px 0 18px;font-size:28px;letter-spacing:6px;font-weight:bold;color:#CFAE5A;"><span class="gmail-screen"><span class="gmail-difference">{{ .Token }}</span></span></p>` + ignore),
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
