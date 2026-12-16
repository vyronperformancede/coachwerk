/**
 * ZENTRALE BETREIBERANGABEN FÜR DIE RECHTSTEXTE
 * ------------------------------------------------------------------
 * Diese Angaben werden in docs/legal/*.md über Platzhalter wie {{name}} eingesetzt
 * (Impressum, Datenschutzerklärung, AGB, AVV).
 *
 * Es werden bewusst KEINE Daten erfunden: Alle Werte stammen ausschließlich vom Betreiber
 * (Stand 11.12.2026: Impressum vyronshop.de, E-Mail-Adressen @a-i-1.de laut Betreiber; kein Datenschutzbeauftragter).
 * Solange eine Pflichtangabe fehlt, zeigen die Rechtsseiten automatisch einen Entwurfshinweis
 * und an der Stelle „[fehlt: …]“. Sind alle Pflichtangaben gesetzt, sind die Texte aktiv.
 *
 * Optionale Angaben (leer lassen, wenn nicht zutreffend): Zeilen mit einem leeren optionalen
 * Platzhalter werden beim Rendern weggelassen.
 */
export const legalOperator = {
  /** Name bzw. Firma inkl. Rechtsform, z. B. „Max Mustermann – VYRON“ oder „VYRON GmbH“ */
  name: "Vahdet Özel – VYRON Performance",
  /** Straße und Hausnummer (ladungsfähige Anschrift, kein Postfach) */
  street: "Leinsamenweg 114",
  postalCode: "50933",
  city: "Köln",
  country: "Deutschland",
  /** Allgemeine Kontakt-E-Mail */
  email: "info@a-i-1.de",
  /** Telefonnummer (schnelle Kontaktaufnahme, § 5 Abs. 1 Nr. 2 DDG) */
  phone: "0151 23880293",
  /** Vertretungsberechtigte Person(en) – nur bei Gesellschaften (optional) */
  representative: "",
  /** Registereintrag, z. B. „Amtsgericht Musterstadt, HRB 12345“ (optional) */
  register: "",
  /** USt-IdNr. nach § 27a UStG (optional) */
  vatId: "DE464142910",
  /** Inhaltlich verantwortliche Person nach § 18 Abs. 2 MStV (Name, Anschrift) */
  contentResponsible: "Vahdet Özel, Leinsamenweg 114, 50933 Köln",
  /** E-Mail für Datenschutzanfragen (leer = allgemeine E-Mail) */
  privacyEmail: "datenschutz@a-i-1.de",
  /** Support-Postfach für Hilfe zu App und Konto (optional) */
  supportEmail: "support@a-i-1.de",
  /** Postfach für Abo-Rechnungen und Zahlungsfragen (optional) */
  billingEmail: "rechnung@a-i-1.de",
  /** Postfach für Kooperationen, Influencer und Presse (optional) */
  partnerEmail: "partner@a-i-1.de",
  /** Datenschutzbeauftragte(r) mit Kontakt (optional) */
  dataProtectionOfficer: "",
  /** Zuständige Datenschutz-Aufsichtsbehörde (Bundesland des Sitzes) */
  supervisoryAuthority: "Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen (LDI NRW), Kavalleriestraße 2–4, 40213 Düsseldorf",
  /** Ort des Gerichtsstands für Kaufleute (leer = Sitz des Anbieters) */
  jurisdiction: "",
} as const;

/** Öffentliche Postfächer für App, Hilfe-Center und Kontaktseite (leer = allgemeine E-Mail) */
export const contactEmails = {
  general: legalOperator.email,
  support: legalOperator.supportEmail || legalOperator.email,
  billing: legalOperator.billingEmail || legalOperator.email,
  partner: legalOperator.partnerEmail || legalOperator.email,
  privacy: legalOperator.privacyEmail || legalOperator.email,
} as const;

/** Stand der aktivierten Rechtstexte (wird in den Texten angezeigt) */
export const legalEffectiveDate = "16.12.2026";

const required = ["name", "street", "postalCode", "city", "email", "phone", "contentResponsible", "supervisoryAuthority"] as const;
const optional = ["representative", "register", "vatId", "dataProtectionOfficer", "supportEmail", "billingEmail", "partnerEmail"] as const;

export type LegalKey = keyof typeof legalOperator;

/** Fehlende Pflichtangaben (leer = Rechtstexte sind vollständig und aktiv) */
export function missingLegalFields(): LegalKey[] {
  return required.filter((k) => !legalOperator[k].trim());
}

export function legalTextsActive(): boolean {
  return missingLegalFields().length === 0;
}

/** Ländername in den Übersetzungen der Rechtstexte (docs/legal/en|tr) */
const countryNames: Record<string, Record<string, string>> = { Deutschland: { en: "Germany", tr: "Almanya" } };

/** Werte für die Platzhalter in docs/legal/*.md; `null` = optional und leer (Zeile entfällt) */
export function legalPlaceholders(extra: Record<string, string>, locale: "de" | "en" | "tr" = "de"): Record<string, string | null> {
  const o = { ...legalOperator, country: countryNames[legalOperator.country]?.[locale] ?? legalOperator.country };
  const values: Record<string, string | null> = { ...extra, effectiveDate: legalEffectiveDate };
  for (const k of Object.keys(o) as LegalKey[]) {
    const v = o[k].trim();
    values[k] = v || ((optional as readonly string[]).includes(k) ? null : `[fehlt: ${k}]`);
  }
  values.privacyEmail = o.privacyEmail.trim() || values.email;
  values.jurisdiction = o.jurisdiction.trim() || values.city;
  values.address = [o.street, [o.postalCode, o.city].filter(Boolean).join(" "), o.country].map((s) => s.trim()).filter(Boolean).join(", ") || "[fehlt: address]";
  return values;
}
