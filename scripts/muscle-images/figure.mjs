// Eigenständig gezeichnete, stilisierte Anatomie-Figur (Vorder- und Rückansicht) als SVG.
// Alle Formen sind hier selbst definiert (lizenzfrei). Pfade beschreiben die rechte Bildhälfte
// (x >= 100) und werden an x = 100 gespiegelt.

const BASE = "#1b1b1b";      // Körpersilhouette
const IDLE = "#2e2e2e";      // nicht beteiligte Muskeln
const LINE = "#080808";      // Trennlinien
export const PRIMARY = "#CFAE5A";
export const SECONDARY = "#7d6630";

// Grundsilhouette (rechte Hälfte), gemeinsam für beide Ansichten
const SILHOUETTE = [
  // Hals
  "M100,44 L109,44 C110,54 112,60 118,64 L100,66 Z",
  // Rumpf
  "M100,60 C118,61 136,65 146,71 C158,77 161,90 156,112 C151,138 141,166 134,196 C138,208 142,222 143,238 L100,250 Z",
  // Oberarm
  "M144,72 C160,72 169,88 169,110 C171,132 169,150 165,170 L149,172 C146,150 144,128 146,108 Z",
  // Unterarm
  "M150,160 C164,158 173,170 176,190 C179,210 178,226 176,242 L165,244 C160,226 154,208 150,190 Z",
  // Hand
  "M165,240 C170,236 177,238 179,245 C181,256 179,266 174,270 C169,272 165,264 164,255 Z",
  // Bein
  "M100,240 C116,228 140,226 144,240 C146,268 142,298 134,330 C137,352 135,382 128,410 L115,411 C111,390 108,362 110,338 C106,312 103,284 102,260 Z",
  // Fuß
  "M115,408 L128,407 C132,414 134,421 131,425 L113,425 C111,419 112,413 115,408 Z",
];

// Muskelregionen: [Gruppe, Ansicht, Pfad]
const REGIONS = [
  // ---------- Vorderansicht ----------
  ["back", "front", "M106,62 C118,64 130,68 142,72 C130,76 116,76 106,74 Z"],
  ["shoulders", "front", "M142,71 C157,71 167,82 167,98 C167,108 163,116 157,121 C153,104 147,90 136,80 Z"],
  ["chest", "front", "M101,80 C116,74 132,76 140,82 C150,92 152,104 146,114 C138,124 122,128 108,124 C103,122 101,118 101,112 Z"],
  ["back", "front", "M146,118 C150,124 150,140 144,152 C140,146 140,128 142,120 Z"],
  ["abs", "front", "M101,128 L116,128 C118,148 118,182 116,214 C110,222 104,226 101,228 Z"],
  ["abs", "front", "M120,128 C134,130 142,140 141,158 C140,178 136,196 130,212 L120,214 C122,184 122,152 120,128 Z"],
  ["biceps", "front", "M152,122 C162,118 168,128 168,142 C168,154 164,162 158,168 C152,162 148,150 148,136 C148,128 149,124 152,122 Z"],
  ["forearms", "front", "M155,172 C166,169 172,180 174,196 C176,212 176,226 175,238 L166,240 C162,222 156,206 153,190 C152,180 152,174 155,172 Z"],
  // Quadrizeps: außen, Mitte, innen (Tropfen über dem Knie)
  ["quadriceps", "front", "M127,236 C136,231 143,236 143,248 C144,274 140,300 134,322 C129,314 126,298 125,278 C124,262 124,246 127,236 Z"],
  ["quadriceps", "front", "M106,244 C112,234 120,232 123,238 C123,262 126,292 131,318 C126,322 120,322 117,318 C112,300 108,282 106,262 Z"],
  ["quadriceps", "front", "M106,280 C111,286 115,300 115,314 C115,322 112,327 108,325 C105,314 104,296 106,280 Z"],
  ["calves", "front", "M126,340 C132,342 134,356 133,372 C131,388 128,400 126,406 C123,392 122,368 123,350 C123,344 124,341 126,340 Z"],
  ["calves", "front", "M114,342 C118,338 121,342 121,352 C121,372 120,390 118,402 C114,388 112,368 112,354 C112,348 112,344 114,342 Z"],
  // ---------- Rückansicht ----------
  ["back", "back", "M101,56 C112,62 130,68 144,74 C138,84 126,92 116,106 C108,118 103,128 101,132 Z"],
  ["shoulders", "back", "M144,71 C157,71 167,82 167,98 C165,106 161,114 155,119 C151,102 145,90 136,80 Z"],
  ["back", "back", "M120,94 C130,88 140,86 148,94 C144,100 136,104 124,106 Z"],
  ["back", "back", "M118,110 C128,104 140,102 148,104 C150,126 144,154 134,176 C124,184 114,188 112,190 C112,160 112,132 118,110 Z"],
  ["back", "back", "M101,136 L110,136 C112,158 114,186 114,208 L101,212 Z"],
  ["triceps", "back", "M152,120 C162,116 168,126 168,140 C168,152 164,162 158,168 C152,162 148,150 148,136 C148,128 149,122 152,120 Z"],
  ["forearms", "back", "M155,172 C166,169 172,180 174,196 C176,212 176,226 175,238 L166,240 C162,222 156,206 153,190 C152,180 152,174 155,172 Z"],
  ["glutes", "back", "M101,214 C118,206 138,210 142,226 C146,244 142,258 128,263 C116,267 106,264 101,258 Z"],
  // Beinbeuger: außen und innen
  ["hamstrings", "back", "M124,270 C132,266 140,268 141,278 C141,298 137,314 132,326 C128,322 125,306 124,290 Z"],
  ["hamstrings", "back", "M108,272 C112,268 118,268 121,272 C122,292 124,310 128,326 C120,330 113,326 110,320 C107,304 106,288 108,272 Z"],
  // Waden: zwei Köpfe
  ["calves", "back", "M124,336 C132,334 136,344 136,358 C136,374 132,386 126,392 C124,380 122,360 122,348 C122,342 122,338 124,336 Z"],
  ["calves", "back", "M113,338 C116,334 120,336 120,346 C120,362 121,380 122,392 C116,388 111,374 110,360 C110,350 111,342 113,338 Z"],
];

const DETAIL = {
  // feine Linien für Bauchsegmente (vorne) und Wirbelsäule (hinten)
  front: "M101,150 L117,150 M101,172 L118,172 M101,194 L117,194",
  back: "",
};

/** Liefert die Füllung einer Muskelgruppe abhängig von Primär/Sekundär. */
function fillFor(group, primary, secondary) {
  if (primary.has(group)) return PRIMARY;
  if (secondary.has(group)) return "url(#cw-sec)";
  return IDLE;
}

/**
 * Baut eine Figur als SVG-Gruppe.
 * @param {"front"|"back"} view
 * @param {string[]} primary  anatomische Gruppen (bereits aufgelöst)
 * @param {string[]} secondary
 */
export function figureSvg(view, primary, secondary) {
  const p = new Set(primary);
  const s = new Set(secondary.filter((g) => !p.has(g)));
  const half = (inner) => `<g>${inner}</g><g transform="translate(200,0) scale(-1,1)">${inner}</g>`;
  const sil = SILHOUETTE.map((d) => `<path d="${d}" fill="${BASE}"/>`).join("");
  const regions = REGIONS.filter((r) => r[1] === view)
    .map(([g, , d]) => `<path d="${d}" fill="${fillFor(g, p, s)}" stroke="${LINE}" stroke-width="1.6" stroke-linejoin="round"/>`)
    .join("");
  const detail = DETAIL[view] ? `<path d="${DETAIL[view]}" stroke="${LINE}" stroke-width="1.4" fill="none"/>` : "";
  const head = `<ellipse cx="100" cy="28" rx="16" ry="20" fill="${BASE}"/>`;
  const spine = view === "back" ? `<line x1="100" y1="58" x2="100" y2="212" stroke="${LINE}" stroke-width="1.6"/>` : "";
  return `${head}${half(sil + regions + detail)}${spine}`;
}

export const SVG_DEFS = `<defs><pattern id="cw-sec" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
<rect width="6" height="6" fill="${SECONDARY}"/><rect width="2.4" height="6" fill="${PRIMARY}" opacity="0.75"/></pattern></defs>`;

/** Ordnet Datenbank-Muskelgruppen anatomischen Regionen zu. */
export const ANATOMICAL = ["chest", "back", "shoulders", "biceps", "triceps", "forearms", "quadriceps", "hamstrings", "glutes", "calves", "abs"];
export function resolveGroups(groups) {
  const out = new Set();
  for (const g of groups) {
    if (g === "full_body") ANATOMICAL.forEach((a) => out.add(a));
    else if (ANATOMICAL.includes(g)) out.add(g);
  }
  return [...out];
}
