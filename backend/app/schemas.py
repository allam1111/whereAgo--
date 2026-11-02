"""Pydantic request / response schemas."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    slug: str
    name_ar: str
    name_en: str
    icon: str
    typical_duration_min: int


class AreaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    slug: str
    name_ar: str
    name_en: str
    lat: float | None = None
    lng: float | None = None
    coverage: int = 0


class GovernorateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    slug: str
    name_ar: str
    name_en: str
    is_active: bool
    areas: list[AreaOut] = []


class PlaceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name_ar: str
    name_en: str | None = None
    description: str | None = None
    category: CategoryOut
    area: AreaOut | None = None
    address: str | None = None
    lat: float
    lng: float
    price_level: int
    entry_fee: float | None = None
    avg_cost_per_person: float | None = None
    price_note: str | None = None
    price_is_estimate: bool
    price_updated_at: datetime | None = None
    opening_hours: dict | None = None
    typical_duration_min: int | None = None
    rating: float | None = None
    rating_count: int | None = None
    rating_source: str | None = None
    phone: str | None = None
    website: str | None = None
    booking_required: bool
    good_for_groups: bool
    good_for_families: bool
    tags: list[str] | None = None
    pros: list[str] | None = None
    cons: list[str] | None = None
    image_url: str | None = None
    source: str
    verification_status: str
    last_verified_at: datetime | None = None
    is_featured: bool

    # computed per request
    distance_km: float | None = None
    open_now: bool | None = None  # None = unknown hours


class PlaceList(BaseModel):
    total: int
    items: list[PlaceOut]


# ---------------------------------------------------------------- planner
class PlanRequest(BaseModel):
    lat: float
    lng: float
    people: int = Field(2, ge=1, le=30)
    budget_per_person: float = Field(300, ge=0)
    hours: float = Field(4, ge=1, le=12)
    start_time: str = Field("18:00", pattern=r"^\d{1,2}:\d{2}$")
    day: str | None = Field(None, pattern=r"^(mon|tue|wed|thu|fri|sat|sun)$")
    transport: str = Field("ride", pattern=r"^(car|ride|public|walk)$")
    wants: list[str] = Field(default_factory=lambda: ["activity", "food"])
    # Optional: restrict to these category slugs
    categories: list[str] | None = None
    families: bool = False
    max_radius_km: float = Field(15, gt=0, le=60)


class TravelLeg(BaseModel):
    km: float
    minutes: int
    cost_pp: int
    mode: str
    mode_label: str


class PlanStop(BaseModel):
    place: PlaceOut
    arrive: str
    leave: str
    stay_min: int
    spend_pp: float
    travel_from_previous: TravelLeg | None = None
    open_status: bool | None = None


class PlanOut(BaseModel):
    stops: list[PlanStop]
    total_cost_pp: float
    total_cost_group: float
    total_minutes: int
    within_budget: bool
    notes: list[str] = []


# ---------------------------------------------------------------- feedback
class SuggestionIn(BaseModel):
    kind: str = Field("user", pattern=r"^(user|owner)$")
    name: str = Field(min_length=2, max_length=200)
    category_slug: str | None = None
    area_text: str | None = None
    address: str | None = None
    lat: float | None = None
    lng: float | None = None
    avg_cost_per_person: float | None = Field(None, ge=0)
    notes: str | None = Field(None, max_length=2000)
    contact: str | None = Field(None, max_length=200)


class SuggestionOut(SuggestionIn):
    model_config = ConfigDict(from_attributes=True)
    id: int
    status: str
    place_id: int | None = None
    created_at: datetime


class SuggestionApprove(BaseModel):
    """Optional admin corrections applied before the suggestion becomes a Place."""
    name: str | None = Field(None, min_length=2, max_length=200)
    category_slug: str | None = None
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)
    avg_cost_per_person: float | None = Field(None, ge=0)


class ReportIn(BaseModel):
    reason: str = Field(pattern=r"^(closed|wrong_location|wrong_price|wrong_hours|other)$")
    details: str | None = Field(None, max_length=2000)


class ReportOut(ReportIn):
    model_config = ConfigDict(from_attributes=True)
    id: int
    place_id: int
    status: str
    created_at: datetime
