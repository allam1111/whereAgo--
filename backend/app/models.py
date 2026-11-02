"""ORM models.

Design notes
- Every place stores `source` + `source_ref` + `license` so we always know where
  each record came from and what we are allowed to do with it (OSM = ODbL,
  curated/owner/user = ours, google = must respect Google caching rules).
- Prices: `entry_fee` (ticket to get in) is kept separate from
  `avg_cost_per_person` (typical total spend), and `price_updated_at` +
  `price_is_estimate` tell the user how fresh / reliable the number is.
- Lat/Lng are plain floats now; with PostGIS we add a geography column + GIST index.
"""
from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Governorate(Base):
    __tablename__ = "governorates"
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(50), unique=True)
    name_ar: Mapped[str] = mapped_column(String(100))
    name_en: Mapped[str] = mapped_column(String(100))
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    areas: Mapped[list["Area"]] = relationship(back_populates="governorate")


class Area(Base):
    __tablename__ = "areas"
    id: Mapped[int] = mapped_column(primary_key=True)
    governorate_id: Mapped[int] = mapped_column(ForeignKey("governorates.id"), index=True)
    slug: Mapped[str] = mapped_column(String(50), unique=True)
    name_ar: Mapped[str] = mapped_column(String(100))
    name_en: Mapped[str] = mapped_column(String(100))
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)
    # Rough coverage indicator shown to users: 0..100
    coverage: Mapped[int] = mapped_column(Integer, default=0)
    governorate: Mapped[Governorate] = relationship(back_populates="areas")


class Category(Base):
    __tablename__ = "categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(50), unique=True)
    name_ar: Mapped[str] = mapped_column(String(100))
    name_en: Mapped[str] = mapped_column(String(100))
    icon: Mapped[str] = mapped_column(String(16), default="📍")
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id"), index=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    # Default visit duration used by the outing planner
    typical_duration_min: Mapped[int] = mapped_column(Integer, default=90)
    parent: Mapped["Category | None"] = relationship(remote_side=[id])


class Place(Base):
    __tablename__ = "places"
    id: Mapped[int] = mapped_column(primary_key=True)
    name_ar: Mapped[str] = mapped_column(String(200), index=True)
    name_en: Mapped[str | None] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"), index=True)
    area_id: Mapped[int | None] = mapped_column(ForeignKey("areas.id"), index=True)
    address: Mapped[str | None] = mapped_column(String(300))
    lat: Mapped[float] = mapped_column(Float, index=True)
    lng: Mapped[float] = mapped_column(Float, index=True)

    # Pricing
    price_level: Mapped[int] = mapped_column(Integer, default=2)  # 1..4
    entry_fee: Mapped[float | None] = mapped_column(Float)  # ticket / minimum charge
    avg_cost_per_person: Mapped[float | None] = mapped_column(Float)  # typical total spend
    price_note: Mapped[str | None] = mapped_column(String(300))
    price_is_estimate: Mapped[bool] = mapped_column(Boolean, default=True)
    price_updated_at: Mapped[datetime | None] = mapped_column(DateTime)

    # {"default": ["09:00","23:00"], "fri": ["13:00","01:00"], "closed": ["mon"]}
    opening_hours: Mapped[dict | None] = mapped_column(JSON)
    typical_duration_min: Mapped[int | None] = mapped_column(Integer)

    rating: Mapped[float | None] = mapped_column(Float)
    rating_count: Mapped[int | None] = mapped_column(Integer)
    rating_source: Mapped[str | None] = mapped_column(String(50))

    phone: Mapped[str | None] = mapped_column(String(50))
    website: Mapped[str | None] = mapped_column(String(300))
    booking_required: Mapped[bool] = mapped_column(Boolean, default=False)
    good_for_groups: Mapped[bool] = mapped_column(Boolean, default=True)
    good_for_families: Mapped[bool] = mapped_column(Boolean, default=True)
    tags: Mapped[list | None] = mapped_column(JSON)  # ["nile_view","quiet","romantic",...]
    pros: Mapped[list | None] = mapped_column(JSON)
    cons: Mapped[list | None] = mapped_column(JSON)
    image_url: Mapped[str | None] = mapped_column(String(300))

    # Provenance & quality
    source: Mapped[str] = mapped_column(String(30), default="curated")  # curated|osm|google|owner|user
    source_ref: Mapped[str | None] = mapped_column(String(100), index=True)
    license: Mapped[str | None] = mapped_column(String(100))
    verification_status: Mapped[str] = mapped_column(String(20), default="needs_review")  # verified|needs_review|rejected
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)  # paid placement, always labelled
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    category: Mapped[Category] = relationship()
    area: Mapped[Area | None] = relationship()


class Suggestion(Base):
    """A place suggested by a user or an owner; goes to the admin review queue."""
    __tablename__ = "suggestions"
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(20), default="user")  # user|owner
    name: Mapped[str] = mapped_column(String(200))
    category_slug: Mapped[str | None] = mapped_column(String(50))
    area_text: Mapped[str | None] = mapped_column(String(200))
    address: Mapped[str | None] = mapped_column(String(300))
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)
    avg_cost_per_person: Mapped[float | None] = mapped_column(Float)
    notes: Mapped[str | None] = mapped_column(Text)
    contact: Mapped[str | None] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending|approved|rejected
    # Set when an admin approves the suggestion and a Place is created from it
    place_id: Mapped[int | None] = mapped_column(ForeignKey("places.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Report(Base):
    """User report of wrong / outdated info on a place."""
    __tablename__ = "reports"
    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id"), index=True)
    reason: Mapped[str] = mapped_column(String(50))  # closed|wrong_location|wrong_price|wrong_hours|other
    details: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="open")  # open|resolved
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    place: Mapped[Place] = relationship()
