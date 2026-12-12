// Texte der Startseiten-Karten (de/en/tr) für compose.py: npx tsx scripts/videos/texts.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { de } from "../../src/i18n/messages/de";
import { en } from "../../src/i18n/messages/en";
import { tr } from "../../src/i18n/messages/tr";

const out = Object.fromEntries(Object.entries({ de, en, tr }).map(([k, m]) => [k, {
  coach: m.marketing.features,
  self: { ...m.marketing.featuresSelf, passkey: m.marketing.featurePasskey },
  paths: m.marketing.featuresPaths,
  trialSelf: m.site.home.paths.self.trial,
  trialCoach: m.site.home.paths.coach.trial,
}]));
mkdirSync(".tmp/videos", { recursive: true });
writeFileSync(".tmp/videos/texts.json", JSON.stringify(out, null, 1));
