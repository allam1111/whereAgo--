"""Geo + time helpers (pure Python so they work on SQLite; PostGIS can replace later)."""
import math
from datetime import datetime, time, timedelta

EARTH_KM = 6371.0088
DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
DAY_AR = {"sat": "السبت", "sun": "الأحد", "mon": "الاثنين", "tue": "الثلاثاء",
          "wed": "الأربعاء", "thu": "الخميس", "fri": "الجمعة"}


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_KM * math.asin(math.sqrt(a))


def bounding_box(lat: float, lng: float, radius_km: float):
    """Cheap pre-filter for SQL before the exact haversine check."""
    dlat = radius_km / 111.0
    dlng = radius_km / (111.0 * max(math.cos(math.radians(lat)), 0.01))
    return lat - dlat, lat + dlat, lng - dlng, lng + dlng


# ---------------------------------------------------------------- travel
# Very rough Cairo estimates — clearly labelled as such in the UI.
TRANSPORT = {
    # avg km/h in city traffic, base fare, per-km fare (EGP, whole vehicle)
    "car": {"speed": 22, "base": 0, "per_km": 3.0, "label": "عربية خاصة"},
    "ride": {"speed": 22, "base": 20, "per_km": 9.0, "label": "أوبر / كريم"},
    "public": {"speed": 15, "base": 12, "per_km": 0.8, "label": "مواصلات عامة / مترو"},
    "walk": {"speed": 4.5, "base": 0, "per_km": 0, "label": "مشي"},
}


def estimate_travel(km: float, mode: str, people: int) -> dict:
    t = TRANSPORT.get(mode, TRANSPORT["ride"])
    road_km = km * 1.35  # straight line -> road distance factor
    if mode != "walk" and road_km < 0.8:
        mode, t = "walk", TRANSPORT["walk"]
    minutes = max(5, round(road_km / t["speed"] * 60 + (8 if mode != "walk" else 0)))
    if mode == "public":
        cost_pp = t["base"] + road_km * t["per_km"]
    elif mode in ("ride", "car"):
        cars = max(1, math.ceil(people / 4))
        cost_pp = (t["base"] + road_km * t["per_km"]) * cars / max(people, 1)
    else:
        cost_pp = 0
    return {"km": round(road_km, 1), "minutes": minutes, "cost_pp": round(cost_pp),
            "mode": mode, "mode_label": t["label"]}


# ---------------------------------------------------------------- hours
def _parse(hm: str) -> time:
    h, m = hm.split(":")
    h = int(h)
    return time(23, 59) if h >= 24 else time(h, int(m))


def hours_for_day(opening_hours: dict | None, day: str):
    if not opening_hours:
        return None  # unknown
    if day in (opening_hours.get("closed") or []):
        return []
    rng = opening_hours.get(day) or opening_hours.get("default")
    return rng


def is_open(opening_hours: dict | None, day: str, start: time, end: time | None = None) -> bool | None:
    """True/False if known, None if we have no hours data."""
    rng = hours_for_day(opening_hours, day)
    if rng is None:
        return None
    if rng == []:
        return False
    o, c = _parse(rng[0]), _parse(rng[1])
    end = end or start

    def inside(t: time) -> bool:
        if o <= c:
            return o <= t <= c
        return t >= o or t <= c  # closes after midnight

    return inside(start) and inside(end)


def add_minutes(t: time, minutes: int) -> time:
    return (datetime.combine(datetime.today(), t) + timedelta(minutes=minutes)).time()


def today_key(dt: datetime | None = None) -> str:
    dt = dt or datetime.now()
    return DAYS[dt.weekday()]
