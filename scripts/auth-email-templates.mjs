// Erzeugt die gebrandeten Auth-E-Mail-Vorlagen (Supabase Auth) für „A-I-1 by VYRON“ in supabase/templates/
// und überträgt sie optional in das Cloud-Projekt (Management API).
//   node scripts/auth-email-templates.mjs                 → nur Dateien schreiben
//   node scripts/auth-email-templates.mjs --apply         → zusätzlich in Supabase Cloud setzen
//      benötigt SUPABASE_MGMT_TOKEN (sbp_…) und SUPABASE_REF
// Inhalte: keine sensiblen Daten im Betreff, nur generische Texte. Platzhalter ({{ .ConfirmationURL }} usw.)
// bleiben die Standard-Platzhalter von Supabase Auth – die Funktion der Links ändert sich nicht.
//
// Sprachen: Supabase Auth kennt je Mailart nur EINE Vorlage. Betreff und Inhalt enthalten daher alle drei Sprachen
// (de/en/tr) und wählen per Go-Template anhand von user_metadata.locale ({{ .Data.locale }}). Die Sprache wird bei der
// Registrierung gesetzt und bei jeder Sprachänderung nachgeführt (src/server/auth-locale.ts). Ohne Angabe: Deutsch.
import { mkdir, writeFile } from "node:fs/promises";
// Gemeinsames Layout mit den App-Mails (Node führt TypeScript per Type-Stripping direkt aus)
import { renderEmail, paragraph, button, link } from "../src/lib/email-layout.ts";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://coachwerk.vyronshop.de";
const PRODUCT = "A-I-1 by VYRON";
const URL = "{{ .ConfirmationURL }}";
const p = paragraph;

/** Texte je Sprache (Quelle: Deutsch). {product} wird ersetzt. */
const texts = {
  de: {
    footer: "Diese E-Mail wurde automatisch versendet. Bitte antworte nicht darauf.",
    fallback: "Falls der Button nicht funktioniert, kopiere diesen Link in deinen Browser:",
    ignore: "Wenn du das nicht angefordert hast, kannst du diese E-Mail ignorieren.",
    confirmation: { subject: "Bestätige deine E-Mail-Adresse – {product}", title: "Bestätige deine E-Mail-Adresse", text: "Willkommen bei {product}. Bitte bestätige deine E-Mail-Adresse, um die Registrierung abzuschließen.", button: "E-Mail-Adresse bestätigen" },
    recovery: { subject: "Passwort zurücksetzen – {product}", title: "Passwort zurücksetzen", text: "Wir haben eine Anfrage zum Zurücksetzen deines Passworts erhalten. Über den folgenden Button legst du ein neues Passwort fest.", button: "Neues Passwort festlegen" },
    invite: { subject: "Deine Einladung zu {product}", title: "Du wurdest eingeladen", text: "Du wurdest eingeladen, ein Konto bei {product} zu erstellen.", button: "Einladung annehmen" },
    magic_link: { subject: "Dein Anmeldelink – {product}", title: "Dein Anmeldelink", text: "Über den folgenden Button meldest du dich an. Der Link ist nur kurz gültig und kann nur einmal verwendet werden.", button: "Jetzt anmelden" },
    email_change: { subject: "Bestätige deine neue E-Mail-Adresse – {product}", title: "Neue E-Mail-Adresse bestätigen", text: "Bitte bestätige {{ .NewEmail }} als neue E-Mail-Adresse für dein Konto.", button: "Neue E-Mail-Adresse bestätigen" },
    reauthentication: { subject: "Dein Bestätigungscode – {product}", title: "Dein Bestätigungscode", text: "Mit diesem Code bestätigst du deine Identität. Er ist nur kurz gültig." },
  },
  en: {
    footer: "This email was sent automatically. Please do not reply to it.",
    fallback: "If the button does not work, copy this link into your browser:",
    ignore: "If you did not request this, you can ignore this email.",
    confirmation: { subject: "Confirm your email address – {product}", title: "Confirm your email address", text: "Welcome to {product}. Please confirm your email address to complete your registration.", button: "Confirm email address" },
    recovery: { subject: "Reset your password – {product}", title: "Reset your password", text: "We received a request to reset your password. Use the button below to set a new password.", button: "Set new password" },
    invite: { subject: "Your invitation to {product}", title: "You have been invited", text: "You have been invited to create an account with {product}.", button: "Accept invitation" },
    magic_link: { subject: "Your sign-in link – {product}", title: "Your sign-in link", text: "Use the button below to sign in. The link is only valid for a short time and can only be used once.", button: "Sign in now" },
    email_change: { subject: "Confirm your new email address – {product}", title: "Confirm new email address", text: "Please confirm {{ .NewEmail }} as the new email address for your account.", button: "Confirm new email address" },
    reauthentication: { subject: "Your verification code – {product}", title: "Your verification code", text: "Use this code to confirm your identity. It is only valid for a short time." },
  },
  tr: {
    footer: "Bu e-posta otomatik olarak gönderildi. Lütfen yanıtlama.",
    fallback: "Düğme çalışmazsa bu bağlantıyı tarayıcına kopyala:",
    ignore: "Bunu sen talep etmediysen bu e-postayı yok sayabilirsin.",
    confirmation: { subject: "E-posta adresini onayla – {product}", title: "E-posta adresini onayla", text: "{product} platformuna hoş geldin. Kaydını tamamlamak için lütfen e-posta adresini onayla.", button: "E-posta adresini onayla" },
    recovery: { subject: "Şifreni sıfırla – {product}", title: "Şifreni sıfırla", text: "Şifreni sıfırlamak için bir talep aldık. Aşağıdaki düğmeyle yeni bir şifre belirleyebilirsin.", button: "Yeni şifre belirle" },
    invite: { subject: "{product} davetin", title: "Davet edildin", text: "{product} üzerinde bir hesap oluşturmaya davet edildin.", button: "Daveti kabul et" },
    magic_link: { subject: "Giriş bağlantın – {product}", title: "Giriş bağlantın", text: "Aşağıdaki düğmeyle giriş yaparsın. Bağlantı yalnızca kısa bir süre geçerlidir ve yalnızca bir kez kullanılabilir.", button: "Şimdi giriş yap" },
    email_change: { subject: "Yeni e-posta adresini onayla – {product}", title: "Yeni e-posta adresini onayla", text: "Lütfen {{ .NewEmail }} adresini hesabının yeni e-posta adresi olarak onayla.", button: "Yeni e-posta adresini onayla" },
    reauthentication: { subject: "Doğrulama kodun – {product}", title: "Doğrulama kodun", text: "Bu kodla kimliğini doğrularsın. Kod yalnızca kısa bir süre geçerlidir." },
  },
};
const kinds = ["confirmation", "recovery", "invite", "magic_link", "email_change", "reauthentication"];
const fill = (s) => s.replaceAll("{product}", PRODUCT);

function html(lang, kind) {
  const L = texts[lang], m = L[kind];
  const body = kind === "reauthentication"
    ? p(fill(m.text)) + `<p style="margin:8px 0 18px;font-size:28px;letter-spacing:6px;font-weight:bold;color:#CFAE5A;"><span class="gmail-screen"><span class="gmail-difference">{{ .Token }}</span></span></p>` + p(L.ignore)
    : p(fill(m.text)) + button(m.button, URL) + p(`${L.fallback}<br>${link(URL)}`) + p(L.ignore);
  return renderEmail({
    lang, title: fill(m.title), bodyHtml: body, product: PRODUCT, claim: "ONE BRAND. ONE VISION. ONE SYSTEM.", tagline: "All-in-One Coaching Platform",
    footer: L.footer, siteUrl: SITE,
  });
}

// Sprachwahl im Go-Template. printf "%v" macht aus einer fehlenden Angabe den Text "<nil>" (kein Template-Fehler).
const LOCALE = `{{ $l := printf "%v" .Data.locale }}`;
const byLocale = (f) => `${LOCALE}{{ if eq $l "en" }}${f("en")}{{ else if eq $l "tr" }}${f("tr")}{{ else }}${f("de")}{{ end }}`;

const templates = Object.fromEntries(kinds.map((kind) => [kind, {
  subject: byLocale((lang) => fill(texts[lang][kind].subject)),
  html: byLocale((lang) => html(lang, kind)),
}]));

await mkdir("supabase/templates", { recursive: true });
for (const [key, t] of Object.entries(templates)) {
  await writeFile(`supabase/templates/${key}.html`, t.html);
  await writeFile(`supabase/templates/${key}.subject.txt`, t.subject);
}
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
