"""FastAPI application.

Run:  uvicorn app.main:app --reload     (from the backend/ folder)
Docs: http://127.0.0.1:8000/docs
"""
import os
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from . import geo, seed
from .database import get_db
from .models import Category, Governorate, Place, Report, Suggestion
from .planner import build_plan
from .schemas import (CategoryOut, GovernorateOut, PlaceList, PlaceOut, PlanOut, PlanRequest,
                      ReportIn, ReportOut, SuggestionApprove, SuggestionIn, SuggestionOut)
from .services import active_places, place_from_suggestion, to_out


@asynccontextmanager
async def lifespan(_: FastAPI):
    seed.run()  # creates tables; seeds only when the DB is empty
    yield


app = FastAPI(title="تخرج فين API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)


def require_admin(x_admin_token: str | None = Header(None)):
    token = os.getenv("ADMIN_TOKEN")
    if not token:
        raise HTTPException(503, "Admin endpoints disabled (ADMIN_TOKEN not set)")
    if x_admin_token != token:
        raise HTTPException(401, "Invalid admin token")


# ---------------------------------------------------------------- public
@app.get("/api/health")
def health():
    return {"status": "ok", "time": datetime.now().isoformat(timespec="seconds")}


@app.get("/api/governorates", response_model=list[GovernorateOut])
def governorates(db: Session = Depends(get_db)):
    return db.scalars(select(Governorate).order_by(Governorate.is_active.desc(), Governorate.id)).all()


@app.get("/api/categories", response_model=list[CategoryOut])
def categories(db: Session = Depends(get_db)):
    return db.scalars(select(Category).order_by(Category.sort_order)).all()


@app.get("/api/places", response_model=PlaceList)
def list_places(
    q: str | None = Query(None, description="search in Arabic/English name"),
    category: str | None = None,
    area: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
    radius_km: float = Query(10, gt=0, le=100),
    max_cost: float | None = Query(None, ge=0, description="max avg cost per person"),
    open_now: bool = False,
    sort: str = Query("rating", pattern="^(rating|distance|price)$"),
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    stmt = active_places(db)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Place.name_ar.ilike(like), Place.name_en.ilike(like)))
    if category:
        stmt = stmt.join(Category, Place.category_id == Category.id).where(Category.slug == category)
    if area:
        from .models import Area
        stmt = stmt.join(Area, Place.area_id == Area.id).where(Area.slug == area)
    if lat is not None and lng is not None:
        s, n, w, e = geo.bounding_box(lat, lng, radius_km)
        stmt = stmt.where(Place.lat.between(s, n), Place.lng.between(w, e))

    now = datetime.now()
    items = [to_out(p, lat, lng, now) for p in db.scalars(stmt).unique()]

    if lat is not None and lng is not None:
        items = [i for i in items if i.distance_km is not None and i.distance_km <= radius_km]
    if max_cost is not None:
        items = [i for i in items if (i.avg_cost_per_person if i.avg_cost_per_person is not None
                                      else (i.entry_fee or 0)) <= max_cost]
    if open_now:
        items = [i for i in items if i.open_now is not False]

    if sort == "distance" and lat is not None:
        items.sort(key=lambda i: i.distance_km or 0)
    elif sort == "price":
        items.sort(key=lambda i: i.avg_cost_per_person or i.entry_fee or 0)
    else:
        items.sort(key=lambda i: (i.is_featured, i.rating or 0), reverse=True)

    return PlaceList(total=len(items), items=items[offset:offset + limit])


@app.get("/api/places/{place_id}", response_model=PlaceOut)
def get_place(place_id: int, lat: float | None = None, lng: float | None = None,
              db: Session = Depends(get_db)):
    place = db.scalars(active_places(db).where(Place.id == place_id)).unique().first()
    if not place:
        raise HTTPException(404, "Place not found")
    return to_out(place, lat, lng)


@app.post("/api/plan", response_model=PlanOut)
def plan(req: PlanRequest, db: Session = Depends(get_db)):
    return build_plan(db, req)


@app.get("/api/travel")
def travel(lat1: float, lng1: float, lat2: float, lng2: float,
           mode: str = Query("ride", pattern="^(car|ride|public|walk)$"),
           people: int = Query(1, ge=1, le=30)):
    km = geo.haversine_km(lat1, lng1, lat2, lng2)
    return geo.estimate_travel(km, mode, people)


@app.post("/api/suggestions", response_model=SuggestionOut, status_code=201)
def create_suggestion(body: SuggestionIn, db: Session = Depends(get_db)):
    s = Suggestion(**body.model_dump())
    db.add(s)
    db.commit()
    db.refresh(s)
    return s


@app.post("/api/places/{place_id}/reports", response_model=ReportOut, status_code=201)
def report_place(place_id: int, body: ReportIn, db: Session = Depends(get_db)):
    if not db.get(Place, place_id):
        raise HTTPException(404, "Place not found")
    r = Report(place_id=place_id, **body.model_dump())
    db.add(r)
    db.commit()
    db.refresh(r)
    return r


# ---------------------------------------------------------------- admin
@app.get("/api/admin/suggestions", response_model=list[SuggestionOut], dependencies=[Depends(require_admin)])
def admin_suggestions(status: str = "pending", db: Session = Depends(get_db)):
    return db.scalars(select(Suggestion).where(Suggestion.status == status)
                      .order_by(Suggestion.created_at.desc())).all()


def _pending_suggestion(db: Session, sid: int) -> Suggestion:
    s = db.get(Suggestion, sid)
    if not s:
        raise HTTPException(404, "Suggestion not found")
    if s.status != "pending":
        raise HTTPException(409, f"الاقتراح ده اتراجع قبل كده ({s.status})")
    return s


@app.post("/api/admin/suggestions/{sid}/approve", response_model=SuggestionOut,
          dependencies=[Depends(require_admin)])
def admin_approve_suggestion(sid: int, body: SuggestionApprove | None = None,
                             db: Session = Depends(get_db)):
    """Approve and turn the suggestion into a (needs_review) Place.

    The admin may correct / fill name, category and location in the body.
    """
    s = _pending_suggestion(db, sid)
    if body:
        for k, v in body.model_dump(exclude_none=True).items():
            setattr(s, k, v)
    if not s.category_slug or not db.scalar(select(Category.id).where(Category.slug == s.category_slug)):
        raise HTTPException(422, "اختار تصنيف صحيح للمكان قبل القبول")
    if s.lat is None or s.lng is None:
        raise HTTPException(422, "حدد موقع المكان (lat, lng) قبل القبول")
    place = place_from_suggestion(db, s)
    s.place_id = place.id
    s.status = "approved"
    db.commit()
    db.refresh(s)
    return s


@app.post("/api/admin/suggestions/{sid}/reject", response_model=SuggestionOut,
          dependencies=[Depends(require_admin)])
def admin_reject_suggestion(sid: int, db: Session = Depends(get_db)):
    s = _pending_suggestion(db, sid)
    s.status = "rejected"
    db.commit()
    db.refresh(s)
    return s


@app.get("/api/admin/reports", response_model=list[ReportOut], dependencies=[Depends(require_admin)])
def admin_reports(status: str = "open", db: Session = Depends(get_db)):
    return db.scalars(select(Report).where(Report.status == status)
                      .order_by(Report.created_at.desc())).all()


@app.post("/api/admin/reports/{rid}/resolve", response_model=ReportOut, dependencies=[Depends(require_admin)])
def admin_resolve_report(rid: int, db: Session = Depends(get_db)):
    r = db.get(Report, rid)
    if not r:
        raise HTTPException(404, "Report not found")
    r.status = "resolved"
    db.commit()
    db.refresh(r)
    return r


@app.get("/api/admin/stats", dependencies=[Depends(require_admin)])
def admin_stats(db: Session = Depends(get_db)):
    count = lambda stmt: db.scalar(stmt) or 0  # noqa: E731
    return {
        "places": count(select(func.count(Place.id))),
        "needs_review": count(select(func.count(Place.id)).where(Place.verification_status == "needs_review")),
        "pending_suggestions": count(select(func.count(Suggestion.id)).where(Suggestion.status == "pending")),
        "open_reports": count(select(func.count(Report.id)).where(Report.status == "open")),
    }


# ---------------------------------------------------------------- frontend
# Mounted last so that /api/* routes win.
_FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
if _FRONTEND.is_dir():
    app.mount("/", StaticFiles(directory=_FRONTEND, html=True), name="frontend")
