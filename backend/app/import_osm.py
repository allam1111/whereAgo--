"""Import REAL places from OpenStreetMap (Overpass API) for Cairo / Giza.

Run (from backend/):   python -m app.import_osm [--dry-run] [--limit-per-cat 60]

What is imported
- Only named places inside the Cairo+Giza bounding box, mapped to our categories.
- Coordinates, names, phone, website come straight from OSM (source="osm",
  source_ref="node/123", license="ODbL — © OpenStreetMap contributors").
- OSM has NO prices or ratings, so those stay empty (the UI shows
  "السعر غير معروف"); nothing is invented. Opening hours are left empty too
  (OSM's syntax is richer than our model), so hours show as "غير مؤكدة".
- Every place is verification_status="needs_review".

Safe to re-run: places already imported (same source_ref) or that match an
existing place (similar name within ~300 m) are skipped.
"""
import argparse
import re
import sys
import time

import httpx
from sqlalchemy import select

from . import geo
from .database import SessionLocal
from .models import Category, Place
from .seed import run as ensure_schema
from .services import match_area

OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
BBOX = "29.85,30.95,30.20,31.55"  # south,west,north,east
LICENSE = "ODbL — © OpenStreetMap contributors"
DEDUPE_KM = 0.3

# category slug -> list of Overpass tag filters
QUERIES: dict[str, list[str]] = {
    "restaurant": ['["amenity"="restaurant"]["website"]', '["amenity"="restaurant"]["phone"]',
                   '["amenity"="restaurant"]["brand"]', '["amenity"="restaurant"]["wikidata"]'],
    "cafe": ['["amenity"="cafe"]["website"]', '["amenity"="cafe"]["phone"]',
             '["amenity"="cafe"]["brand"]', '["amenity"="cafe"]["cuisine"]'],
    "park": ['["leisure"="park"]', '["leisure"="garden"]'],
    "museum": ['["tourism"="museum"]'],
    "historical": ['["historic"~"^(castle|fort|archaeological_site|monument|ruins|city_gate|tomb)$"]',
                   '["tourism"="attraction"]["historic"]'],
    "entertainment": ['["tourism"~"^(theme_park|zoo|aquarium)$"]',
                      '["leisure"~"^(water_park|bowling_alley|amusement_arcade|escape_game)$"]'],
    "cinema": ['["amenity"="cinema"]'],
    "mall": ['["shop"="mall"]'],
}

# Categories where thousands of unremarkable entries exist: keep only the ones
# that look "established" (have extra tags), so the list isn't junk.
NEEDS_DETAIL = {"restaurant", "cafe"}
DETAIL_TAGS = ("website", "contact:website", "phone", "contact:phone", "opening_hours", "cuisine", "brand", "wikidata")

AR = re.compile(r"[\u0600-\u06FF]")


def norm(s: str) -> str:
    s = re.sub(r"[\u064B-\u065F\u0640]", "", s.lower())          # diacritics, tatweel
    s = re.sub(r"[أإآ]", "ا", s).replace("ى", "ي").replace("ة", "ه")
    s = re.sub(r"\b(cafe|coffee|restaurant|مطعم|كافيه|مقهي|مقهى|كافي)\b", " ", s)
    return re.sub(r"[^0-9a-z\u0600-\u06FF]+", "", s)


def fetch(cat: str) -> list[dict]:
    body = "".join(f"nwr{f}[name]({BBOX});" for f in QUERIES[cat])
    query = f"[out:json][timeout:90];({body});out center tags;"
    last = None
    for url in OVERPASS * 2:
        try:
            r = httpx.post(url, data={"data": query}, timeout=180, headers={"User-Agent": "ekhrog-import/0.1"})
            r.raise_for_status()
            return r.json()["elements"]
        except Exception as e:  # try next mirror
            last = e
            time.sleep(5)
    raise RuntimeError(f"Overpass failed for {cat}: {last}")


def to_place_fields(el: dict, cat: str) -> dict | None:
    t = el.get("tags", {})
    lat = el.get("lat") or el.get("center", {}).get("lat")
    lng = el.get("lon") or el.get("center", {}).get("lon")
    if lat is None or lng is None:
        return None
    name_ar = t.get("name:ar") or (t["name"] if AR.search(t.get("name", "")) else None)
    name_en = t.get("name:en") or (t["name"] if not AR.search(t.get("name", "")) else None)
    name_ar = name_ar or name_en
    if not name_ar:
        return None
    if cat in NEEDS_DETAIL and sum(k in t for k in DETAIL_TAGS) < 1:
        return None
    addr = " ".join(filter(None, [t.get("addr:housenumber"), t.get("addr:street"), t.get("addr:suburb") or t.get("addr:city")]))
    web = t.get("website") or t.get("contact:website")
    return dict(
        name_ar=name_ar.strip(), name_en=(name_en or "").strip() or None,
        lat=float(lat), lng=float(lng), address=addr or None,
        phone=t.get("phone") or t.get("contact:phone"),
        website=web if web and web.startswith("http") else None,
        source="osm", source_ref=f"{el['type']}/{el['id']}", license=LICENSE,
        _rank=sum(k in t for k in DETAIL_TAGS) + (2 if "wikidata" in t else 0) + (1 if "name:ar" in t and "name:en" in t else 0),
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--limit-per-cat", type=int, default=60)
    ap.add_argument("--only", nargs="*", help="category slugs")
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    ensure_schema()
    with SessionLocal() as db:
        cats = {c.slug: c for c in db.scalars(select(Category))}
        existing = [(p.id, norm(p.name_ar), norm(p.name_en or ""), p.lat, p.lng, p.source_ref)
                    for p in db.scalars(select(Place))]
        known_refs = {e[5] for e in existing if e[5]}
        added = 0
        for slug in args.only or QUERIES:
            if slug not in cats:
                print(f"! category {slug} missing — skipped")
                continue
            try:
                elements = fetch(slug)
            except RuntimeError as e:
                print(f"! {e} — skipped, re-run later with --only {slug}")
                continue
            cands = [f for f in (to_place_fields(e, slug) for e in elements) if f]
            cands.sort(key=lambda f: -f["_rank"])
            n_new = skipped = 0
            for f in cands:
                if n_new >= args.limit_per_cat:
                    break
                if f["source_ref"] in known_refs:
                    skipped += 1
                    continue
                n1, n2 = norm(f["name_ar"]), norm(f["name_en"] or "")
                dup = any(
                    geo.haversine_km(f["lat"], f["lng"], e[3], e[4]) <= DEDUPE_KM
                    and ((n1 and n1 in (e[1], e[2])) or (n2 and n2 in (e[1], e[2])))
                    for e in existing)
                if dup:
                    skipped += 1
                    continue
                rank = f.pop("_rank")
                area = match_area(db, f["lat"], f["lng"], None)
                place = Place(
                    category=cats[slug], area=area,
                    price_level=2, price_is_estimate=True,
                    price_note="السعر غير معروف — اسأل المكان قبل ما تروح",
                    rating=None, rating_source=None,
                    verification_status="needs_review", **f)
                if not args.dry_run:
                    db.add(place)
                existing.append((0, n1, n2, f["lat"], f["lng"], f["source_ref"]))
                known_refs.add(f["source_ref"])
                n_new += 1
            print(f"{slug:14} osm={len(elements):5}  usable={len(cands):5}  new={n_new:3}  skipped(dup)={skipped}")
            added += n_new
            if not args.dry_run:
                db.commit()
            time.sleep(1)  # be polite to the public Overpass servers
        if not args.dry_run:
            db.commit()
        print(("DRY RUN — " if args.dry_run else "") + f"total new places: {added}")


if __name__ == "__main__":
    main()
