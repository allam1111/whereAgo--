import glob
import json
import os
import re
from typing import Dict, List, Optional

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
EXPORTS_DIR = os.path.join(BASE_DIR, "data", "exports")
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", ".."))
WEBSITE_PLACES_PATH = os.path.join(PROJECT_ROOT, "frontend", "lo_places.json")


def map_category_slug(cat_name: str, raw_cat: str = "") -> str:
    text = f"{cat_name} {raw_cat}".strip()
    if "كافيه" in text or "مقهى" in text or "قهوة" in text or "cafe" in text.lower():
        return "cafe"
    if "مطعم" in text or "مطاعم" in text or "أكل" in text or "restaurant" in text.lower():
        return "restaurant"
    if "حديق" in text or "حدائق" in text or "متنزه" in text or "park" in text.lower():
        return "park"
    if "متحف" in text or "متاحف" in text or "museum" in text.lower():
        return "museum"
    if "تاريخ" in text or "معالم" in text or "أثر" in text:
        return "historical"
    if "سينما" in text or "cinema" in text.lower():
        return "cinema"
    if "مول" in text or "تسوق" in text or "mall" in text.lower():
        return "mall"
    if "نيل" in text or "مركب" in text or "nile" in text.lower():
        return "nile"
    if "ترفيه" in text or "أنشطة" in text or "ملاهي" in text or "ألعاب" in text:
        return "entertainment"
    return "entertainment"


def clean_city_name(city: str) -> str:
    c = (city or "").strip()
    if c == "التجمع الخامس (القاهرة الجديدة)":
        return "التجمع الخامس"
    return c or "القاهرة"


def clean_address(addr: str) -> str:
    if not addr:
        return ""
    lines = []
    for line in str(addr).splitlines():
        line = re.sub(r"[\ue000-\uf8ff]", "", line).strip()
        if not line:
            continue
        if any(skip in line for skip in ("سيغلق قريبًا", "مفتوح", "مغلق", "يفتح")):
            continue
        lines.append(line)
    return " - ".join(lines).strip()


THEME_POOLS = {
    "park": ["assets/themes/park.jpg", "assets/themes/park_2.jpg", "assets/themes/park_3.jpg", "assets/themes/park_4.jpg"],
    "museum": ["assets/themes/museum.jpg", "assets/themes/museum_2.jpg", "assets/themes/museum_3.jpg", "assets/themes/museum_4.jpg"],
    "historical": ["assets/themes/museum_2.jpg", "assets/themes/museum_3.jpg", "assets/themes/museum_4.jpg", "assets/themes/museum.jpg"],
    "gallery": ["assets/themes/gallery_1.jpg", "assets/themes/gallery_2.jpg"],
    "cafe": ["assets/themes/cafe.jpg", "assets/themes/cafe_2.jpg"],
    "restaurant": ["assets/themes/restaurant.jpg", "assets/themes/restaurant_2.jpg", "assets/themes/restaurant_3.jpg", "assets/themes/restaurant_4.jpg"],
    "mall": ["assets/themes/mall.jpg", "assets/themes/mall_2.jpg", "assets/themes/mall_3.jpg"],
    "nile": ["assets/themes/nile.jpg", "assets/themes/nile_2.jpg", "assets/themes/nile_3.jpg"],
    "cinema": ["assets/themes/cinema.jpg", "assets/themes/cinema_2.jpg", "assets/themes/cinema_3.jpg"],
    "entertainment": ["assets/themes/entertainment.jpg", "assets/themes/entertainment_2.jpg", "assets/themes/entertainment_3.jpg"],
}

def _pick_variant(pool_key: str, seed_text: str) -> str:
    pool = THEME_POOLS.get(pool_key, THEME_POOLS["restaurant"])
    h = sum(ord(ch) for ch in (seed_text or ""))
    return pool[h % len(pool)]

def get_thematic_image(name: str, slug: str, raw_cat: str = "") -> str:
    txt = f"{name} {raw_cat}".lower()
    if re.search(r"كشري|كشرى|koshary|koshari", txt):
        return "assets/themes/koshary.jpg"
    if re.search(r"فول|فلافل|طعمية|طعميه|falafel|foul", txt):
        return "assets/themes/falafel.jpg"
    if re.search(r"مشويات|كباب|كفتة|كفته|حاتي|حاتى|grill|kebab|kofta|bbq", txt):
        return "assets/themes/grill.jpg"
    if re.search(r"سمك|اسماك|أسماك|بحرية|بحريه|فسخاني|سي فود|seafood|fish", txt):
        return "assets/themes/seafood.jpg"
    if re.search(r"بيتزا|pizza|إيطالي|ايطالي", txt):
        return "assets/themes/pizza.jpg"
    if re.search(r"برجر|burger", txt):
        return "assets/themes/burger.jpg"
    if re.search(r"شاورما|كريب|فطير|ساندوتش|shawarma|crepe", txt):
        return "assets/themes/shawarma.jpg"
    if re.search(r"فراخ|دجاج|بروستد|كنتاكي|chicken|fried", txt):
        return "assets/themes/chicken.jpg"
    if re.search(r"سوشي|ياباني|آسيوي|اسيوي|sushi|kazoku", txt):
        return "assets/themes/sushi.jpg"
    if re.search(r"حلو|حلويات|كنافة|بسبوسة|وافل|ايس كريم|آيس كريم|مخبوزات|bakery|cake|dessert|ice cream|waffle", txt):
        return "assets/themes/dessert.jpg"
    if re.search(r"جاليري|جاليرى|معرض|حرف يدوية|فنون|gallery|art", txt):
        return _pick_variant("gallery", name)
    if re.search(r"ممشى|كورنيش|مركب|فلوكة|نيل|river|nile", txt):
        return _pick_variant("nile", name)
    return _pick_variant(slug if slug in THEME_POOLS else "restaurant", name)


def normalize_name_key(name: str) -> str:
    s = re.sub(r"[\u064B-\u065F\u0670]", "", str(name or ""))
    s = s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ى", "ي").replace("ة", "ه")
    s = re.sub(r"\s+", " ", s).strip().lower()
    return s


def parse_float(val, default: Optional[float] = None) -> Optional[float]:
    try:
        s = str(val).replace(",", ".").strip()
        return float(s) if s else default
    except (ValueError, TypeError):
        return default


def parse_int(val, default: int = 0) -> int:
    try:
        s = re.sub(r"[^\d]", "", str(val))
        return int(s) if s else default
    except (ValueError, TypeError):
        return default


def sync_exports_to_website(
    exports_dir: str = EXPORTS_DIR,
    output_path: str = WEBSITE_PLACES_PATH,
    city_filter: Optional[str] = None,
    min_rating: float = 4.0,
    max_rating: float = 5.0,
    min_reviews: int = 100,
) -> Dict[str, int]:
    """Read all JSON exports from lo/data/exports and write filtered, cleaned places to frontend/lo_places.json."""
    json_files = sorted(glob.glob(os.path.join(exports_dir, "*.json")))
    deduped: Dict[tuple, dict] = {}
    city_target = clean_city_name(city_filter).lower() if city_filter else None

    for fpath in json_files:
        try:
            with open(fpath, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            continue

        file_city = data.get("city", "")
        file_gov = data.get("governorate", "القاهرة")
        categories = data.get("categories", {})
        if not isinstance(categories, dict):
            continue

        for cat_name, items in categories.items():
            if not isinstance(items, list):
                continue
            for item in items:
                name = str(item.get("name", "")).strip()
                if not name:
                    continue

                area = clean_city_name(item.get("city") or file_city)
                if city_target and area.lower() != city_target:
                    continue
                lat = parse_float(item.get("lat"))
                lng = parse_float(item.get("lng"))
                if lat is None or lng is None or (lat == 0 and lng == 0):
                    continue

                slug = map_category_slug(item.get("query_category") or cat_name, item.get("category", ""))
                rating = parse_float(item.get("rating"), 0.0)
                reviews = parse_int(item.get("reviews_count"), 0)
                if rating is None or rating < min_rating or rating > max_rating:
                    continue
                if reviews < min_reviews:
                    continue
                rating = max(1.0, min(5.0, round(rating, 1)))
                addr = clean_address(item.get("address", ""))
                raw_cat = str(item.get("category", "")).strip()
                # Clean raw_cat like "4.8(3,192) مقهى" -> "مقهى"
                short_type = re.sub(r"^[\d.,]+\s*\([\d,]+\)\s*", "", raw_cat).strip()
                desc_parts = [p for p in [short_type or cat_name, addr] if p]
                description = " · ".join(desc_parts) if desc_parts else f"{cat_name} في {area}"

                cost_val = parse_float(item.get("price") or item.get("avg_cost_per_person"), 0) or 0
                raw_img = str(item.get("image_url", "")).strip()
                if not raw_img or "/a/" in raw_img.lower() or "/a-/" in raw_img.lower() or "ggpht" in raw_img.lower():
                    img_url = get_thematic_image(name, slug, raw_cat)
                else:
                    img_url = raw_img

                place_obj = {
                    "name_ar": name,
                    "category_slug": slug,
                    "area_name": area,
                    "governorate": item.get("governorate") or file_gov,
                    "address": addr,
                    "description": description,
                    "phone": str(item.get("phone", "")).strip(),
                    "website": str(item.get("website", "")).strip(),
                    "maps_url": str(item.get("maps_url", "")).strip(),
                    "image_url": img_url,
                    "lat": lat,
                    "lng": lng,
                    "rating": rating,
                    "reviews_count": reviews,
                    "avg_cost_per_person": int(round(cost_val)) if cost_val > 0 else 0,
                    "entry_fee": 0,
                    "is_featured": bool(rating and rating >= 4.7 and reviews >= 500),
                    "source": "lo_scraper",
                }

                key = normalize_name_key(name)
                prev = deduped.get(key)
                if not prev or (
                    (reviews > prev.get("reviews_count", 0))
                    or (len(addr) > len(prev.get("address", "")) and reviews >= prev.get("reviews_count", 0))
                ):
                    deduped[key] = place_obj

    places: List[dict] = []
    for idx, p in enumerate(
        sorted(deduped.values(), key=lambda x: (-x["reviews_count"], -(x["rating"] or 0))),
        start=1,
    ):
        p["id"] = f"lo_{idx}"
        places.append(p)

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(places, f, ensure_ascii=False, indent=2)

    return {"files": len(json_files), "places": len(places)}


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--city", default=None, help="Filter by city name")
    parser.add_argument("--min-rating", type=float, default=4.0)
    parser.add_argument("--max-rating", type=float, default=5.0)
    parser.add_argument("--min-reviews", type=int, default=100)
    args = parser.parse_args()
    stats = sync_exports_to_website(
        city_filter=args.city,
        min_rating=args.min_rating,
        max_rating=args.max_rating,
        min_reviews=args.min_reviews,
    )
    print(f"Synced {stats['places']} unique places from {stats['files']} export files -> {WEBSITE_PLACES_PATH}")
