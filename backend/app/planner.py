"""Outing planner: greedy itinerary builder.

Given a start point, group size, budget, time window and what the user wants
(e.g. an activity then food), pick for each slot the best place that is
  * close to where we currently are,
  * open when we would arrive and while we stay,
  * affordable with the remaining budget (including transport),
  * well rated.
It is intentionally simple and explainable — every skipped slot adds a note.
"""
from datetime import datetime, time

from sqlalchemy.orm import Session

from . import geo
from .schemas import PlanOut, PlanRequest, PlanStop, TravelLeg
from .services import active_places, spend_per_person, to_out
from .models import Place

# Logical "wants" -> category slugs. A want that is itself a category slug also works.
WANT_GROUPS = {
    "activity": ["park", "museum", "historical", "entertainment", "nile", "cinema", "mall"],
    "food": ["restaurant"],
    "coffee": ["cafe"],
    "walk": ["park", "nile", "historical"],
    "culture": ["museum", "historical"],
    "fun": ["entertainment", "cinema", "mall"],
}


def _to_minutes(t: time) -> int:
    return t.hour * 60 + t.minute


def _from_minutes(m: int) -> time:
    m %= 24 * 60
    return time(m // 60, m % 60)


def _fmt(m: int) -> str:
    return _from_minutes(m).strftime("%H:%M")


def _score(place: Place, dist_km: float, spend: float, budget_left: float) -> float:
    rating = place.rating or 3.5
    score = rating * 2
    score -= min(dist_km, 20) * 0.35           # closer is better
    if budget_left > 0:
        score -= (spend / budget_left) * 1.5   # don't burn the whole budget on one stop
    if place.is_featured:
        score += 0.3                           # paid placement: small, and always labelled in UI
    return score


def build_plan(db: Session, req: PlanRequest) -> PlanOut:
    h, m = req.start_time.split(":")
    start_min = int(h) * 60 + int(m)
    day = req.day or geo.today_key()
    now_dt = datetime.now()

    all_places = list(db.scalars(active_places(db)).unique())
    if req.categories:
        all_places = [p for p in all_places if p.category.slug in req.categories]
    if req.families:
        all_places = [p for p in all_places if p.good_for_families]
    if req.people >= 5:
        all_places = [p for p in all_places if p.good_for_groups]

    notes: list[str] = []
    stops: list[PlanStop] = []
    used: set[int] = set()
    cur_lat, cur_lng = req.lat, req.lng
    clock = start_min
    end_limit = start_min + int(req.hours * 60)
    budget_left = req.budget_per_person

    for want in req.wants:
        slugs = set(WANT_GROUPS.get(want, [want]))
        best = None
        for p in all_places:
            if p.id in used or p.category.slug not in slugs:
                continue
            dist = geo.haversine_km(cur_lat, cur_lng, p.lat, p.lng)
            if dist > req.max_radius_km:
                continue
            leg = geo.estimate_travel(dist, req.transport, req.people)
            stay = p.typical_duration_min or p.category.typical_duration_min
            arrive = clock + leg["minutes"]
            leave = arrive + stay
            if leave > end_limit:
                # Try to shorten the stay to fit, but never below 40 minutes
                stay = end_limit - arrive
                if stay < 40:
                    continue
                leave = arrive + stay
            spend = spend_per_person(p)
            if spend + leg["cost_pp"] > budget_left:
                continue
            open_status = geo.is_open(p.opening_hours, day, _from_minutes(arrive), _from_minutes(leave))
            if open_status is False:
                continue
            s = _score(p, dist, spend, budget_left)
            if open_status is None:
                s -= 0.5  # unknown hours: slightly less trustworthy
            if best is None or s > best[0]:
                best = (s, p, dist, leg, arrive, leave, stay, spend, open_status)

        if best is None:
            notes.append(f"مفيش مكان مناسب لـ «{want}» في الوقت والميزانية دول.")
            continue

        _, p, dist, leg, arrive, leave, stay, spend, open_status = best
        used.add(p.id)
        stops.append(PlanStop(
            place=to_out(p, req.lat, req.lng, now_dt),
            arrive=_fmt(arrive), leave=_fmt(leave), stay_min=stay, spend_pp=round(spend),
            travel_from_previous=TravelLeg(**leg), open_status=open_status,
        ))
        budget_left -= spend + leg["cost_pp"]
        clock = leave
        cur_lat, cur_lng = p.lat, p.lng

    spend_total = sum(s.spend_pp + (s.travel_from_previous.cost_pp if s.travel_from_previous else 0)
                      for s in stops)
    if any(s.place.price_is_estimate for s in stops):
        notes.append("الأسعار تقديرية وممكن تتغير — راجع المكان قبل ما تروح.")
    if any(s.open_status is None for s in stops):
        notes.append("بعض الأماكن مواعيدها غير مؤكدة.")

    return PlanOut(
        stops=stops,
        total_cost_pp=round(spend_total),
        total_cost_group=round(spend_total * req.people),
        total_minutes=(clock - start_min) if stops else 0,
        within_budget=spend_total <= req.budget_per_person,
        notes=notes,
    )
