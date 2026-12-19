#!/usr/bin/env python3
"""Legt die Apple-Abos (Auto-Renewable Subscriptions) für Selbst-Tracker in App Store Connect an.

Idempotent: Vorhandene Gruppe/Produkte/Texte/Preise/Angebote werden erkannt und übersprungen.
Läuft im Codemagic-Workflow `ios-iap-setup` mit dem App-Store-Connect-Schlüssel der Integration.
Umgebung: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY (PEM-Inhalt).
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import jwt  # PyJWT

API = "https://api.appstoreconnect.apple.com"
BUNDLE_ID = "de.vyronshop.ai1"
GROUP_NAME = "A-I-1"
DRY = os.environ.get("DRY_RUN") == "true"

GROUP_LOC = {
    "de-DE": "A-I-1 Selbst-Tracker",
    "en-US": "A-I-1 Self-Tracker",
    "tr": "A-I-1 Kendi Takibim",
}

# groupLevel: 1 = höchste Stufe (Premium). Monat und Jahr eines Plans teilen die Stufe.
PLANS = [
    ("premium", 1, "Premium", "14.99", "149.99"),
    ("plus", 2, "Plus", "9.99", "99.99"),
    ("basic", 3, "Basic", "4.99", "49.99"),
]

PERIOD_TEXT = {
    "de-DE": ("monatlich", "jährlich", "{plan}-Plan, alle Funktionen des Plans"),
    "en-US": ("monthly", "yearly", "{plan} plan with all of its features"),
    "tr": ("aylık", "yıllık", "{plan} planı, tüm plan özellikleriyle"),
}

REVIEW_NOTE = (
    "Self-tracker subscription for A-I-1 (fitness, training and nutrition tracking). "
    "Unlocks the features of the {plan} plan for the signed-in user. "
    "Coach accounts are billed outside the app (B2B)."
)


def token():
    now = int(time.time())
    return jwt.encode(
        {"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"},
        os.environ["ASC_KEY"],
        algorithm="ES256",
        headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"},
    )


_tok = {"v": None, "t": 0}


def call(method, path, body=None, ok_conflict=False):
    if time.time() - _tok["t"] > 900:
        _tok["v"], _tok["t"] = token(), time.time()
    url = path if path.startswith("http") else API + path
    data = json.dumps(body).encode() if body is not None else None
    for attempt in range(5):
        req = urllib.request.Request(url, data=data, method=method)
        req.add_header("Authorization", "Bearer " + _tok["v"])
        req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read()
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            txt = e.read().decode(errors="replace")
            if e.code == 429 or e.code >= 500:
                time.sleep(2 + attempt * 3)
                continue
            if e.code == 409 and ok_conflict:
                return {"_conflict": txt}
            raise SystemExit(f"{method} {path} -> {e.code}: {txt[:1500]}")
    raise SystemExit(f"{method} {path}: zu viele Wiederholungen")


def get_all(path):
    out, url = [], path
    while url:
        r = call("GET", url)
        out += r.get("data", [])
        url = r.get("links", {}).get("next")
    return out


def rel(t, i):
    return {"data": {"type": t, "id": i}}


def post(t, attrs, rels, ok_conflict=False):
    if DRY:
        print("  [dry] POST", t, attrs)
        return {"data": {"id": "dry"}}
    return call("POST", "/v1/" + t, {"data": {"type": t, "attributes": attrs, "relationships": rels}}, ok_conflict)


def main():
    apps = call("GET", "/v1/apps?filter[bundleId]=" + BUNDLE_ID)["data"]
    if not apps:
        raise SystemExit("App nicht gefunden")
    app_id = apps[0]["id"]
    print("App:", app_id)

    groups = get_all(f"/v1/apps/{app_id}/subscriptionGroups?limit=50")
    group = next((g for g in groups if g["attributes"]["referenceName"] == GROUP_NAME), None)
    if group:
        gid = group["id"]
        print("Gruppe vorhanden:", gid)
    else:
        gid = post("subscriptionGroups", {"referenceName": GROUP_NAME}, {"app": rel("apps", app_id)})["data"]["id"]
        print("Gruppe angelegt:", gid)

    have_loc = {l["attributes"]["locale"] for l in get_all(f"/v1/subscriptionGroups/{gid}/subscriptionGroupLocalizations")} if gid != "dry" else set()
    for loc, name in GROUP_LOC.items():
        if loc not in have_loc:
            post("subscriptionGroupLocalizations", {"name": name, "locale": loc}, {"subscriptionGroup": rel("subscriptionGroups", gid)})
            print("  Gruppentext", loc)

    existing = {s["attributes"]["productId"]: s for s in get_all(f"/v1/subscriptionGroups/{gid}/subscriptions?limit=50")} if gid != "dry" else {}

    territories = None
    for key, level, plan, pm, py in PLANS:
        for period, price, idx in (("ONE_MONTH", pm, 0), ("ONE_YEAR", py, 1)):
            pid = f"ai1.{key}.{'monthly' if idx == 0 else 'yearly'}"
            label_de = f"{plan} {PERIOD_TEXT['de-DE'][idx]}"
            if pid in existing:
                sid = existing[pid]["id"]
                print(f"{pid}: vorhanden ({sid})")
            else:
                sid = post(
                    "subscriptions",
                    {
                        "name": label_de,
                        "productId": pid,
                        "subscriptionPeriod": period,
                        "groupLevel": level,
                        "familySharable": False,
                        "reviewNote": REVIEW_NOTE.format(plan=plan),
                    },
                    {"group": rel("subscriptionGroups", gid)},
                )["data"]["id"]
                print(f"{pid}: angelegt ({sid})")
            if DRY:
                continue

            # Texte
            have = {l["attributes"]["locale"] for l in get_all(f"/v1/subscriptions/{sid}/subscriptionLocalizations")}
            for loc, (mo, yr, desc) in PERIOD_TEXT.items():
                if loc in have:
                    continue
                name = f"{plan} {mo if idx == 0 else yr}"
                d = desc.format(plan=plan)
                assert len(name) <= 30 and len(d) <= 45, (name, d)
                post("subscriptionLocalizations", {"name": name, "description": d, "locale": loc}, {"subscription": rel("subscriptions", sid)})
                print("  Text", loc)

            # Preis Deutschland finden, dann Apples Umrechnung für alle Länder übernehmen
            prices = get_all(f"/v1/subscriptions/{sid}/prices?limit=200&include=territory")
            if prices:
                print(f"  Preise vorhanden ({len(prices)} Länder)")
            else:
                pts = get_all(f"/v1/subscriptions/{sid}/pricePoints?filter[territory]=DEU&limit=200")
                pp = next((p for p in pts if abs(float(p["attributes"]["customerPrice"]) - float(price)) < 0.001), None)
                if not pp:
                    raise SystemExit(f"Kein Preispunkt {price} EUR für {pid}")
                eq = get_all(f"/v1/subscriptionPricePoints/{pp['id']}/equalizations?limit=200&include=territory")
                points = [(pp["id"], "DEU")] + [
                    (p["id"], p["relationships"]["territory"]["data"]["id"]) for p in eq
                ]
                points = [x for x in points if x[1] != "CHN"]
                for ppid, terr in points:
                    post("subscriptionPrices", {"startDate": None, "preserveCurrentPrice": False},
                         {"subscription": rel("subscriptions", sid), "subscriptionPricePoint": rel("subscriptionPricePoints", ppid)},
                         ok_conflict=True)
                territories = [t for _, t in points]
                print(f"  Preis {price} EUR + {len(points) - 1} weitere Länder gesetzt")

            # Gratis-Woche
            offers = get_all(f"/v1/subscriptions/{sid}/introductoryOffers?limit=200")
            if offers:
                print(f"  Gratis-Woche vorhanden ({len(offers)})")
            else:
                if territories is None:
                    territories = sorted({p["relationships"]["territory"]["data"]["id"] for p in prices if p.get("relationships", {}).get("territory", {}).get("data")}) or ["DEU"]
                n = 0
                for terr in territories:
                    r = post("subscriptionIntroductoryOffers",
                             {"duration": "ONE_WEEK", "offerMode": "FREE_TRIAL", "numberOfPeriods": 1},
                             {"subscription": rel("subscriptions", sid), "territory": rel("territories", terr)},
                             ok_conflict=True)
                    if "_conflict" not in r:
                        n += 1
                    elif n == 0 and not globals().get("_shown"):
                        globals()["_shown"] = True
                        print("  Konflikt Gratis-Woche:", r["_conflict"][:1200])
                print(f"  Gratis-Woche in {n} Ländern")

            # Verfügbarkeit (alle Länder mit Preis, neue Länder automatisch)
            if territories:
                post("subscriptionAvailabilities", {"availableInNewTerritories": True},
                     {"subscription": rel("subscriptions", sid),
                      "availableTerritories": {"data": [{"type": "territories", "id": t} for t in territories]}},
                     ok_conflict=True)
                print(f"  Verfügbar in {len(territories)} Ländern")

    print("\nFertig. Stand:")
    for s in get_all(f"/v1/subscriptionGroups/{gid}/subscriptions?limit=50"):
        a = s["attributes"]
        print(f"  {a['productId']:22} {a.get('subscriptionPeriod')} Stufe {a.get('groupLevel')} Status {a.get('state')}")


if __name__ == "__main__":
    main()
