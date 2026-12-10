/** Liest Bestätigungslinks aus dem lokalen Mailpit (Supabase-Entwicklungsstack). */
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

export async function latestLinkFor(email: string, timeoutMs = 15_000): Promise<string> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const msg = list.messages?.[0];
    if (msg) {
      const full = await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json();
      const match = String(full.HTML ?? full.Text).match(/href="([^"]+)"/) ?? String(full.Text).match(/(https?:\/\/\S+)/);
      if (match) return match[1].replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Keine Mail für ${email}`);
}

/** Sucht eine Mail mit Betreff (Teilstring) an den Empfänger und liefert Betreff + Text. */
export async function findMail(email: string, subjectPart: string, timeoutMs = 15_000): Promise<{ subject: string; text: string }> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const msg = (list.messages ?? []).find((m: { Subject: string }) => m.Subject.includes(subjectPart));
    if (msg) {
      const full = await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json();
      return { subject: msg.Subject, text: String(full.Text) };
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Keine Mail „${subjectPart}“ für ${email}`);
}
