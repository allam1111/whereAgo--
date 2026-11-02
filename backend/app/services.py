"""Shared query / serialisation helpers."""
import re
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from . import geo
from .models import Area, Category, Place, Suggestion
from .schemas import PlaceOut

# An approved suggestion is attached to the nearest known area within this radius.
AREA_MATCH_KM = 6
_PHONE = re.compile(r"\+?[\d\s\-]{7,20}")


def to_out(place: Place, lat: float | None = None, lng: float | None = None,
           when: datetime | None = None) -> PlaceOut:
    out = PlaceOut.model_validate(place)
    if lat is not None and lng is not None:
        out.distance_km = round(geo.haversine_km(lat, lng, place.lat, place.lng), 2)
    when = when or datetime.now()
    out.open_now = geo.is_open(place.opening_hours, geo.today_key(when), when.time())
    return out


def active_places(db: Session):
    return (select(Place)
            .options(joinedload(Place.category), joinedload(Place.area))
            .where(Place.is_active.is_(True), Place.verification_status != "rejected"))


def spend_per_person(place: Place) -> float:
    """Best guess of what one person spends at this place."""
    if place.avg_cost_per_person is not None:
        return float(place.avg_cost_per_person)
    return float(place.entry_fee or 0)


def price_level_for(avg: float | None) -> int:
    if avg is None:
        return 2
    return 1 if avg < 100 else 2 if avg < 250 else 3 if avg < 500 else 4


def match_area(db: Session, lat: float, lng: float, area_text: str | None) -> Area | None:
    """Nearest area by distance; falls back to a name match on the free-text area."""
    areas = db.scalars(select(Area)).all()
    near = [(geo.haversine_km(lat, lng, a.lat, a.lng), a) for a in areas if a.lat is not None]
    near = [x for x in near if x[0] <= AREA_MATCH_KM]
    if near:
        return min(near, key=lambda x: x[0])[1]
    if area_text:
        t = area_text.strip().lower()
        for a in areas:
            if t and (t in a.name_ar or a.name_ar in t or t in a.name_en.lower()):
                return a
    return None


def place_from_suggestion(db: Session, s: Suggestion) -> Place:
    """Create a Place from an approved suggestion.

    The caller must make sure `s.category_slug`, `s.lat` and `s.lng` are set.
    The place starts as `needs_review` with an estimated price, exactly like the
    seed data, so the UI keeps labelling it honestly until it is verified.
    """
    category = db.scalar(select(Category).where(Category.slug == s.category_slug))
    if category is None:
        raise ValueError(f"Unknown category: {s.category_slug}")
    now = datetime.utcnow()
    place = Place(
        name_ar=s.name.strip(),
        description=s.notes,
        category=category,
        area=match_area(db, s.lat, s.lng, s.area_text),
        address=s.address or s.area_text,
        lat=s.lat, lng=s.lng,
        price_level=price_level_for(s.avg_cost_per_person),
        avg_cost_per_person=s.avg_cost_per_person,
        price_note="سعر من اقتراح مستخدم — راجع المكان قبل الذهاب" if s.avg_cost_per_person is not None else None,
        price_is_estimate=True,
        price_updated_at=now if s.avg_cost_per_person is not None else None,
        phone=s.contact if s.kind == "owner" and s.contact and _PHONE.fullmatch(s.contact.strip()) else None,
        source="owner" if s.kind == "owner" else "user",
        source_ref=f"suggestion:{s.id}",
        license="ours",
        verification_status="needs_review",
    )
    db.add(place)
    db.flush()  # assign place.id
    return place
