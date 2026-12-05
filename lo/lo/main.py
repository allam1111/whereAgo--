import os
import json
import asyncio
import threading
from typing import List, Dict, Optional
from fastapi import FastAPI, BackgroundTasks, HTTPException
from fastapi.responses import HTMLResponse, FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from scraper.maps_scraper import GoogleMapsScraper
from scraper.excel_exporter import ExcelExporter
from sync_to_website import sync_exports_to_website

app = FastAPI(title="مستكشف ومستخرج أماكن مصر من Google Maps")

# Directories
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
EXPORTS_DIR = os.path.join(DATA_DIR, "exports")
STATIC_DIR = os.path.join(BASE_DIR, "static")
TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")

os.makedirs(EXPORTS_DIR, exist_ok=True)
os.makedirs(STATIC_DIR, exist_ok=True)
os.makedirs(TEMPLATES_DIR, exist_ok=True)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# Exporter instance
exporter = ExcelExporter(export_dir=EXPORTS_DIR)

# Global scraping state
class ScrapeSession:
    def __init__(self):
        self.is_running = False
        self.stop_requested = False
        self.current_governorate = ""
        self.current_city = ""
        self.categories = []
        self.current_category = ""
        self.message = "النظام جاهز لبدء الاستخراج"
        self.progress_percent = 0
        self.results_by_category: Dict[str, List[dict]] = {}
        self.all_places: List[dict] = []
        self.last_exported_file: Optional[str] = None
        self.last_exported_filename: Optional[str] = None
        self.scraper_instance: Optional[GoogleMapsScraper] = None

session = ScrapeSession()

def load_egypt_data():
    file_path = os.path.join(DATA_DIR, "egypt_cities.json")
    if os.path.exists(file_path):
        with open(file_path, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"governorates": [], "default_categories": []}

class ScrapeRequest(BaseModel):
    governorate: str
    city: str
    categories: List[str] # List of category IDs or custom names
    max_per_category: int = 15
    deep_search: bool = True
    export_mode: str = "single" # "single" (one combined file) or "split" (one file per district/city)
    selected_cities: Optional[List[str]] = None
    min_reviews: int = 0

def _build_city_tasks(cat_name: str, city: str, gov: str, deep_search: bool, city_center=None):
    clean_query = f"{cat_name} في {city} {gov}"
    if city_center:
        lat, lng = city_center
        if not deep_search:
            return [(clean_query, (lat, lng))]
        # 5-point geographic grid inside the chosen city (~2.4 km offsets)
        offsets = [
            (0.0, 0.0),
            (0.022, 0.0),
            (-0.022, 0.0),
            (0.0, 0.022),
            (0.0, -0.022),
        ]
        return [(f"{cat_name} {city}", (lat + dlat, lng + dlng)) for dlat, dlng in offsets]

    if not deep_search:
        return [(f"{cat_name} {city} {gov} مصر", None)]

    candidates = [
        f"{cat_name} في {city} {gov}",
        f"{cat_name} وسط {city} {gov}",
        f"{cat_name} شمال {city} {gov}",
        f"{cat_name} جنوب {city} {gov}",
        f"{cat_name} شرق {city} {gov}",
        f"{cat_name} غرب {city} {gov}",
    ]
    return [(q, None) for q in candidates]

def run_scraper_thread(req: ScrapeRequest):
    global session
    session.is_running = True
    session.stop_requested = False
    session.current_governorate = req.governorate
    session.current_city = req.city
    session.categories = req.categories
    session.results_by_category = {cat: [] for cat in req.categories}
    session.all_places = []
    session.progress_percent = 0
    session.last_exported_file = None
    session.last_exported_filename = None

    egypt_data = load_egypt_data()
    cat_query_map = {}
    for cat in egypt_data.get("default_categories", []):
        cat_query_map[cat["id"]] = cat.get("query", cat["name_ar"])
        cat_query_map[cat["name_ar"]] = cat.get("query", cat["name_ar"])

    scraper = GoogleMapsScraper(headless=True)
    session.scraper_instance = scraper

    total_categories = len(req.categories)

    try:
        # Resolve target cities: either selected/all neighborhoods of the governorate ("بحث شامل") or a single city
        is_all_cities = req.city.startswith("كل أنحاء") or req.city.strip().upper() == "ALL_CITIES"
        if is_all_cities:
            if req.selected_cities:
                target_cities = [c for c in req.selected_cities if str(c).strip()]
            else:
                gov_obj = next((g for g in egypt_data.get("governorates", []) if g.get("name_ar") == req.governorate), None)
                target_cities = list(gov_obj.get("cities", [])) if gov_obj and gov_obj.get("cities") else [req.governorate]
        else:
            target_cities = [req.city]

        total_steps = max(1, len(target_cities) * total_categories)
        step_counter = 0
        seen_global_keys = set()
        is_unlimited = (req.max_per_category <= 0 or req.max_per_category >= 99999)

        for city_idx, target_city in enumerate(target_cities):
            if session.stop_requested:
                session.message = "تم إيقاف عملية الاستخراج بواسطة المستخدم."
                break

            session.current_city = target_city
            session.message = f"[{city_idx + 1}/{len(target_cities)}] جاري تحديد الموقع الجغرافي لـ {target_city}..."
            city_center = scraper.get_city_center(target_city, req.governorate)
            max_radius_km = 18.0 if city_center else 0.0
            city_results_by_cat: Dict[str, List[dict]] = {cat: [] for cat in req.categories}

            for idx, cat_name in enumerate(req.categories):
                if session.stop_requested:
                    session.message = "تم إيقاف عملية الاستخراج بواسطة المستخدم."
                    break

                session.current_category = f"{cat_name} ({target_city})" if len(target_cities) > 1 else cat_name
                sub_tasks = _build_city_tasks(cat_name, target_city, req.governorate, req.deep_search, city_center)

                base_progress = int((step_counter / total_steps) * 100)
                session.progress_percent = base_progress

                cat_places = []
                seen_cat_keys = set()
                seen_city_cat_names = set()

                for q_idx, (search_query, task_center) in enumerate(sub_tasks):
                    if session.stop_requested:
                        break
                    if not is_unlimited and len(cat_places) >= req.max_per_category:
                        break

                    remaining = 0 if is_unlimited else max(1, req.max_per_category - len(cat_places))
                    sub_span = (100 / total_steps) / len(sub_tasks)
                    sub_base = base_progress + (q_idx * sub_span)

                    def on_progress(p_data, _sub_base=sub_base, _sub_span=sub_span, _q_idx=q_idx, _tc=target_city, _ci=city_idx):
                        if p_data.get("status") == "processing":
                            item_count = p_data.get("count", 0)
                            total_items = p_data.get("total", 100) or 1
                            cat_prog = (item_count / total_items) * _sub_span
                            session.progress_percent = min(99, int(_sub_base + cat_prog))
                            city_tag = f"{_tc} · " if len(target_cities) > 1 else ""
                            session.message = f"[{city_tag}نطاق {_q_idx + 1}/{len(sub_tasks)}] {p_data.get('message', '')}"

                            if "current_item" in p_data and p_data["current_item"]:
                                item = p_data["current_item"]
                                name_l = item.get("name", "").strip().lower()
                                addr_l = item.get("address", "").strip().lower()
                                dedup_key = (name_l, addr_l or _tc.lower())
                                if dedup_key not in seen_cat_keys and dedup_key not in seen_global_keys:
                                    seen_cat_keys.add(dedup_key)
                                    seen_global_keys.add(dedup_key)
                                    if name_l:
                                        seen_city_cat_names.add(name_l)
                                    item["query_category"] = cat_name
                                    item["governorate"] = req.governorate
                                    item["city"] = _tc
                                    cat_places.append(item)
                                    session.all_places.append(item)
                        elif p_data.get("status") == "loading":
                            city_tag = f"{_tc} · " if len(target_cities) > 1 else ""
                            session.message = f"[{city_tag}نطاق {_q_idx + 1}/{len(sub_tasks)}] {p_data.get('message', '')}"

                    found_places = scraper.scrape_query(
                        query=search_query,
                        max_results=remaining,
                        progress_callback=on_progress,
                        deep_search=req.deep_search,
                        center_coords=task_center,
                        zoom=14,
                        filter_center=city_center,
                        max_radius_km=max_radius_km,
                        skip_names=seen_city_cat_names,
                        min_reviews=req.min_reviews,
                    )

                    # Ensure any items not captured via callback are merged cleanly
                    for p in found_places:
                        name_l = p.get("name", "").strip().lower()
                        addr_l = p.get("address", "").strip().lower()
                        dedup_key = (name_l, addr_l or target_city.lower())
                        if dedup_key not in seen_cat_keys and dedup_key not in seen_global_keys:
                            seen_cat_keys.add(dedup_key)
                            seen_global_keys.add(dedup_key)
                            if name_l:
                                seen_city_cat_names.add(name_l)
                            p["query_category"] = cat_name
                            p["governorate"] = req.governorate
                            p["city"] = target_city
                            cat_places.append(p)
                            session.all_places.append(p)

                cat_places.sort(
                    key=lambda x: (
                        int(str(x.get("reviews_count") or "0") or 0),
                        float(str(x.get("rating") or "0").replace(",", ".") or 0),
                    ),
                    reverse=True,
                )
                city_results_by_cat[cat_name] = cat_places
                session.results_by_category[cat_name].extend(cat_places)
                step_counter += 1

                # Incremental Export in single-file mode (or single city)
                if cat_places and (req.export_mode != "split" or len(target_cities) == 1):
                    try:
                        fpath, fname = exporter.export_to_excel(
                            items_by_category=session.results_by_category,
                            city_name=req.city,
                            gov_name=req.governorate
                        )
                        session.last_exported_file = fpath
                        session.last_exported_filename = fname
                    except Exception as ex:
                        print("Incremental export error:", ex)

            # In split mode, export a dedicated Excel + JSON file for each finished district/city
            if req.export_mode == "split" and len(target_cities) > 1 and any(city_results_by_cat.values()):
                try:
                    fpath, fname = exporter.export_to_excel(
                        items_by_category=city_results_by_cat,
                        city_name=target_city,
                        gov_name=req.governorate
                    )
                    session.last_exported_file = fpath
                    session.last_exported_filename = fname
                except Exception as ex:
                    print("Split city export error:", ex)

        # Deduplicate places across results
        seen = set()
        deduped_by_cat = {}
        for cat, list_p in session.results_by_category.items():
            deduped_by_cat[cat] = []
            for p in list_p:
                ident = p.get("name", "").strip().lower()
                if ident and ident not in seen:
                    seen.add(ident)
                    deduped_by_cat[cat].append(p)
                elif not ident:
                    deduped_by_cat[cat].append(p)
        
        session.results_by_category = deduped_by_cat
        # Re-flatten
        flat_list = []
        for l in deduped_by_cat.values():
            flat_list.extend(l)
        session.all_places = flat_list

        # Final Export to Excel
        if session.all_places:
            session.message = "جاري إنشاء وتنسيق ملف الإكسيل الاحترافي..."
            file_path, filename = exporter.export_to_excel(
                items_by_category=session.results_by_category,
                city_name=req.city,
                gov_name=req.governorate
            )
            session.last_exported_file = file_path
            session.last_exported_filename = filename
            try:
                sync_stats = sync_exports_to_website()
                session.message = f"تم الانتهاء بنجاح! تم استخراج {len(session.all_places)} مكان ومزامنة {sync_stats['places']} مكان مع الموقع."
            except Exception as sync_ex:
                print("Website sync error:", sync_ex)
                session.message = f"تم الانتهاء بنجاح! تم استخراج {len(session.all_places)} مكان وحفظ ملف الإكسيل."
        else:
            session.message = "اكتمل البحث، ولكن لم يتم العثور على أماكن في هذه المنطقة."

        session.progress_percent = 100

    except Exception as e:
        session.message = f"حدث خطأ أثناء الاستخراج: {str(e)}"
    finally:
        # Guarantee export if any places exist
        if session.all_places and not session.last_exported_filename:
            try:
                fpath, fname = exporter.export_to_excel(
                    items_by_category=session.results_by_category,
                    city_name=req.city,
                    gov_name=req.governorate
                )
                session.last_exported_file = fpath
                session.last_exported_filename = fname
            except Exception:
                pass
        scraper.close()
        session.is_running = False
        session.scraper_instance = None

@app.get("/", response_class=HTMLResponse)
@app.get("/maps", response_class=HTMLResponse)
@app.get("/admin", response_class=HTMLResponse)
@app.get("/places", response_class=HTMLResponse)
def index():
    html_path = os.path.join(TEMPLATES_DIR, "index.html")
    if os.path.exists(html_path):
        with open(html_path, "r", encoding="utf-8") as f:
            return f.read()
    return "<h1>Templates not found</h1>"

@app.get("/api/locations")
def get_locations():
    data = load_egypt_data()
    return JSONResponse(content=data)

@app.post("/api/sync-website")
def api_sync_website():
    stats = sync_exports_to_website()
    return JSONResponse(content={"ok": True, **stats})

@app.post("/api/scrape/start")
def start_scrape(req: ScrapeRequest, background_tasks: BackgroundTasks):
    global session
    if session.is_running:
        raise HTTPException(status_code=400, detail="هناك عملية استخراج جارية بالفعل!")

    thread = threading.Thread(target=run_scraper_thread, args=(req,), daemon=True)
    thread.start()
    return {"status": "started", "message": "تم بدء مهمة الاستخراج بنجاح"}

@app.post("/api/scrape/stop")
def stop_scrape():
    global session
    if not session.is_running:
        return {"status": "idle", "message": "لا توجد عملية جارية حالياً"}

    session.stop_requested = True
    if session.scraper_instance:
        session.scraper_instance.stop()
    return {"status": "stopping", "message": "جاري إيقاف العملية..."}

@app.get("/api/scrape/status")
def get_status():
    return {
        "is_running": session.is_running,
        "governorate": session.current_governorate,
        "city": session.current_city,
        "current_category": session.current_category,
        "progress_percent": session.progress_percent,
        "message": session.message,
        "total_extracted": len(session.all_places),
        "last_exported_filename": session.last_exported_filename,
        "places": session.all_places[-50:] # Latest 50 places for fast preview
    }

@app.post("/api/open-exports-folder")
def open_exports_folder():
    """فتح مجلد ملفات الإكسيل على جهاز الكمبيوتر مباشرة"""
    try:
        os.makedirs(EXPORTS_DIR, exist_ok=True)
        os.startfile(EXPORTS_DIR)
        return {"status": "success", "message": "تم فتح المجلد في ويندوز بنجاح"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/open-file/{filename}")
def open_file_locally(filename: str):
    """فتح ملف إكسيل محدد في برنامج Excel على الجهاز"""
    try:
        file_path = os.path.join(EXPORTS_DIR, filename)
        if os.path.exists(file_path):
            os.startfile(file_path)
            return {"status": "success", "message": f"تم فتح الملف: {filename}"}
        else:
            raise HTTPException(status_code=404, detail="الملف غير موجود")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/exports")
def list_exports():
    if not os.path.exists(EXPORTS_DIR):
        return []
    files = []
    for f in os.listdir(EXPORTS_DIR):
        if f.endswith(".xlsx"):
            full_path = os.path.join(EXPORTS_DIR, f)
            stat = os.stat(full_path)
            files.append({
                "filename": f,
                "size_kb": round(stat.st_size / 1024, 1),
                "created_at": stat.st_mtime
            })
    files.sort(key=lambda x: x["created_at"], reverse=True)
    return files

@app.get("/api/places/latest")
def get_latest_places():
    """واجهة برمجية API يمكن لموقعك الإلكتروني الاتصال بها مباشرة لجلب البيانات كـ JSON"""
    return {
        "status": "success",
        "count": len(session.all_places),
        "places": session.all_places
    }

@app.get("/api/exports/download-json/{filename}")
def download_export_json(filename: str):
    """تنزيل ملف الـ JSON المخصص لمطوري الويب والمواقع"""
    json_filename = filename.replace(".xlsx", ".json")
    file_path = os.path.join(EXPORTS_DIR, json_filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="ملف الـ JSON غير موجود")
    return FileResponse(file_path, filename=json_filename, media_type="application/json")

@app.get("/api/exports/download/{filename}")
def download_export(filename: str):
    file_path = os.path.join(EXPORTS_DIR, filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="الملف غير موجود")
    return FileResponse(file_path, filename=filename, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8585, reload=True)

