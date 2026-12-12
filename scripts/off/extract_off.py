#!/usr/bin/env python3
"""
Auszug aus dem Open-Food-Facts-CSV-Export (en.openfoodfacts.org.products.csv.gz):
nur in Deutschland oder der Türkei verkaufte Produkte mit Barcode, Namen und vollständigen Grund-Nährwerten.

Aufruf:  python3 -I scripts/off/extract_off.py <products.csv.gz> <ausgabe.tsv>
Lizenz der Daten: Open Database License (ODbL), Quelle openfoodfacts.org. Der erzeugte Auszug ist eine
abgeleitete Datenbank und unterliegt ebenfalls der ODbL.
"""
import csv, gzip, re, sys

csv.field_size_limit(1 << 30)
src, dst = sys.argv[1], sys.argv[2]

def num(v, mx):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return x if 0 <= x <= mx else None

def clean(s, n):
    s = re.sub(r"\s+", " ", (s or "").replace("\t", " ")).strip()
    return s[:n] if s else ""

seen = set()
kept = 0
with gzip.open(src, "rt", encoding="utf-8", errors="replace", newline="") as f, open(dst, "w", encoding="utf-8") as out:
    r = csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE)
    for p in r:
        tags = p.get("countries_tags") or ""
        de, tr = "en:germany" in tags, "en:turkey" in tags
        if not (de or tr):
            continue
        code = (p.get("code") or "").strip()
        if not re.fullmatch(r"[0-9]{8,14}", code) or code in seen:
            continue
        name = clean(p.get("product_name") or p.get("generic_name"), 160)
        if len(name) < 2:
            continue
        kcal = num(p.get("energy-kcal_100g"), 900)
        if kcal is None:
            kj = num(p.get("energy-kj_100g") or p.get("energy_100g"), 3800)
            kcal = round(kj / 4.184, 1) if kj is not None else None
        prot, carb, fat = num(p.get("proteins_100g"), 100), num(p.get("carbohydrates_100g"), 100), num(p.get("fat_100g"), 100)
        if kcal is None or prot is None or carb is None or fat is None or prot + carb + fat > 105:
            continue
        # Plausibilität: Energie aus Makros darf nicht völlig von der Angabe abweichen
        est = prot * 4 + carb * 4 + fat * 9
        if est > 50 and abs(est - kcal) > max(80, est * 0.5):
            continue
        qty = (p.get("quantity") or "").lower()
        unit = "ml" if re.search(r"\d\s*(ml|cl|l)\b", qty) else "g"
        serving = num(p.get("serving_quantity"), 2000)
        brand = clean((p.get("brands") or "").split(",")[0], 120)
        try:
            scans = int(float(p.get("unique_scans_n") or 0))
        except ValueError:
            scans = 0
        row = [code, name, brand, unit, kcal, prot, carb, fat,
               num(p.get("fiber_100g"), 100), num(p.get("sugars_100g"), 100), num(p.get("salt_100g"), 100),
               serving if serving and serving > 0 else None, clean(p.get("serving_size"), 60),
               "t" if de else "f", "t" if tr else "f", scans]
        out.write("\t".join("" if v is None else str(v) for v in row) + "\n")
        seen.add(code)
        kept += 1
print(f"kept {kept}")
