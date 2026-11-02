"""Smoke test: python -m pytest or just `python smoke_test.py` from backend/.

Runs against a throw-away SQLite file so the real ekhrog.db is never touched.
"""
import os
import sys
import tempfile
from pathlib import Path

# Must be set before importing the app (database.py reads them at import time;
# load_dotenv never overrides variables that are already set).
_tmp = Path(tempfile.mkdtemp()) / "smoke.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}"
os.environ["ADMIN_TOKEN"] = "smoke-secret"
sys.stdout.reconfigure(encoding="utf-8")  # Windows consoles default to cp1252

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

ADMIN = {"X-Admin-Token": "smoke-secret"}

with TestClient(app) as c:
    assert c.get("/api/health").json()["status"] == "ok"
    print("governorates:", [g["name_ar"] for g in c.get("/api/governorates").json()])
    print("categories:", len(c.get("/api/categories").json()))

    r = c.get("/api/places", params={"lat": 30.0444, "lng": 31.2357, "radius_km": 5, "sort": "distance", "limit": 5})
    r.raise_for_status()
    d = r.json()
    print("nearby total:", d["total"], [(p["name_ar"], p["distance_km"]) for p in d["items"]])

    r = c.get("/api/places", params={"q": "Azhar"})
    assert r.json()["total"] == 1, r.text
    pid = r.json()["items"][0]["id"]
    assert c.get(f"/api/places/{pid}").status_code == 200
    assert c.get("/api/places/9999").status_code == 404

    plan = c.post("/api/plan", json={
        "lat": 30.0444, "lng": 31.2357, "people": 2, "budget_per_person": 400,
        "hours": 5, "start_time": "17:00", "day": "fri", "transport": "ride",
        "wants": ["activity", "food", "coffee"],
    })
    plan.raise_for_status()
    p = plan.json()
    for s in p["stops"]:
        print(" ", s["arrive"], "-", s["leave"], s["place"]["name_ar"], s["spend_pp"], s["travel_from_previous"])
    print("total pp:", p["total_cost_pp"], "within:", p["within_budget"], "notes:", p["notes"])

    assert c.post(f"/api/places/{pid}/reports", json={"reason": "closed"}).status_code == 201
    assert c.post(f"/api/places/{pid}/reports", json={"reason": "bogus"}).status_code == 422

    # ------------------------------------------------------------ admin
    assert c.get("/api/admin/stats").status_code == 401
    assert c.get("/api/admin/stats", headers={"X-Admin-Token": "nope"}).status_code == 401
    stats = c.get("/api/admin/stats", headers=ADMIN).json()
    print("stats:", stats)
    total_before = c.get("/api/places", params={"limit": 1}).json()["total"]

    # Suggestion without category/location -> approve must ask for them
    bare = c.post("/api/suggestions", json={"name": "مكان جديد"}).json()
    assert bare["place_id"] is None
    assert c.post(f"/api/admin/suggestions/{bare['id']}/approve", headers=ADMIN).status_code == 422
    r = c.post(f"/api/admin/suggestions/{bare['id']}/approve", headers=ADMIN,
               json={"category_slug": "cafe"})
    assert r.status_code == 422, r.text  # still no location

    # ... admin fills them in -> a needs_review Place is created and linked
    r = c.post(f"/api/admin/suggestions/{bare['id']}/approve", headers=ADMIN,
               json={"category_slug": "cafe", "lat": 30.0612, "lng": 31.2197})
    assert r.status_code == 200, r.text
    approved = r.json()
    assert approved["status"] == "approved" and approved["place_id"], approved
    place = c.get(f"/api/places/{approved['place_id']}").json()
    assert place["category"]["slug"] == "cafe"
    assert place["verification_status"] == "needs_review" and place["source"] == "user"
    assert place["area"]["slug"] == "zamalek", place["area"]
    print("approved ->", place["name_ar"], place["area"]["name_ar"])
    assert c.get("/api/places", params={"limit": 1}).json()["total"] == total_before + 1

    # Reviewing twice is refused (no duplicate places)
    assert c.post(f"/api/admin/suggestions/{bare['id']}/approve", headers=ADMIN).status_code == 409
    assert c.post(f"/api/admin/suggestions/{bare['id']}/reject", headers=ADMIN).status_code == 409

    # Owner suggestion with full data, then reject
    owner = c.post("/api/suggestions", json={
        "kind": "owner", "name": "كافيه تجريبي", "category_slug": "cafe",
        "lat": 30.0, "lng": 31.2, "contact": "01000000000",
    }).json()
    r = c.post(f"/api/admin/suggestions/{owner['id']}/reject", headers=ADMIN)
    assert r.status_code == 200 and r.json()["status"] == "rejected" and r.json()["place_id"] is None

    # Reports
    open_reports = c.get("/api/admin/reports", headers=ADMIN).json()
    assert open_reports
    rid = open_reports[0]["id"]
    assert c.post(f"/api/admin/reports/{rid}/resolve", headers=ADMIN).json()["status"] == "resolved"
    assert c.get("/api/admin/stats", headers=ADMIN).json()["open_reports"] == stats["open_reports"] - 1

print("ALL OK")
