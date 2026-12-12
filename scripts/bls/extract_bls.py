"""Extrahiert aus der BLS-4.0-Hauptdatei (Max Rubner-Institut, kostenfrei, ohne Lizenzbarrieren) die Felder,
die A-I-1 nutzt, in eine kompakte CSV: supabase/seed-data/bls/bls_4_0.csv.

Aufruf: python3 -I scripts/bls/extract_bls.py <Pfad zu BLS_4_0_Daten_2025_DE.xlsx>
Quelle: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0. Karlsruhe.
"""
import csv, json, sys
import openpyxl

MACROS = {"kcal": "ENERCC", "protein_g": "PROT625", "carbs_g": "CHO", "fat_g": "FAT", "fiber_g": "FIBT", "sugar_g": "SUGAR"}
# BLS-Code -> (Mikro-Schlüssel in A-I-1, Faktor auf unsere Einheit)
MICROS = {
    "VITA": ("vit_a_ug", 1), "VITC": ("vit_c_mg", 1), "VITD": ("vit_d_ug", 1), "VITE": ("vit_e_mg", 1), "VITK": ("vit_k_ug", 1),
    "THIA": ("vit_b1_mg", 1), "RIBF": ("vit_b2_mg", 1), "VITB6": ("vit_b6_mg", 0.001), "VITB12": ("vit_b12_ug", 1), "FOL": ("folate_ug", 1),
    "CA": ("calcium_mg", 1), "MG": ("magnesium_mg", 1), "K": ("potassium_mg", 1), "NA": ("sodium_mg", 1), "P": ("phosphorus_mg", 1),
    "FE": ("iron_mg", 1), "ZN": ("zinc_mg", 1), "ID": ("iodine_ug", 1), "SE": ("selenium_ug", 1), "CU": ("copper_mg", 0.001),
}

def num(v):
    if v is None or v == "" or v == "-":
        return None
    try:
        n = float(str(v).replace(",", "."))
    except ValueError:
        return None
    return n if n >= 0 else None

def main(path: str) -> None:
    ws = openpyxl.load_workbook(path, read_only=True).worksheets[0]
    rows = ws.iter_rows(values_only=True)
    header = next(rows)
    col = {}
    for i, h in enumerate(header):
        if h and "[" in str(h):
            col[str(h).split(" ")[0]] = i
    out = open("supabase/seed-data/bls/bls_4_0.csv", "w", newline="", encoding="utf-8")
    w = csv.writer(out)
    w.writerow(["code", "name_de", "name_en", *MACROS.keys(), "salt_g", "micros"])
    n = 0
    for r in rows:
        if not r or not r[0]:
            continue
        vals = {k: num(r[col[c]]) for k, c in MACROS.items()}
        if vals["kcal"] is None or vals["kcal"] > 1000:
            continue
        salt = num(r[col["NACL"]]) if "NACL" in col else None
        na = num(r[col["NA"]]) if "NA" in col else None
        if salt is None and na is not None:
            salt = na * 2.5 / 1000
        micros = {}
        for code, (key, f) in MICROS.items():
            if code in col:
                v = num(r[col[code]])
                if v is not None:
                    micros[key] = round(v * f, 3)
        fmt = lambda v, d=2: "" if v is None else f"{round(min(v, 100 if d == 2 else 1000), d):g}"
        w.writerow([r[0], str(r[1]).strip()[:160], str(r[2] or "").strip()[:160], fmt(vals["kcal"], 1),
                    *(fmt(vals[k]) for k in ["protein_g", "carbs_g", "fat_g", "fiber_g", "sugar_g"]), fmt(salt),
                    json.dumps(micros, separators=(",", ":"), sort_keys=True)])
        n += 1
    out.close()
    print(f"{n} Lebensmittel geschrieben")

if __name__ == "__main__":
    main(sys.argv[1])
