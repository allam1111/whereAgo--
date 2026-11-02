# تخرج فين — Backend

FastAPI + SQLAlchemy (SQLite افتراضياً، PostgreSQL عبر `DATABASE_URL`).

## التشغيل
```powershell
cd backend
..\.venv\Scripts\python.exe -m pip install -r requirements.txt
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```
- الـ API docs: http://127.0.0.1:8000/docs
- أول تشغيل بينشئ الجداول ويحط بيانات تجريبية (`app/seed.py`).
- اختبار سريع: `..\.venv\Scripts\python.exe smoke_test.py`

## متغيرات البيئة (`backend/.env`)
| المتغير | الوصف |
|---|---|
| `DATABASE_URL` | الافتراضي SQLite محلي |
| `ADMIN_TOKEN` | لتفعيل `/api/admin/*` (header: `X-Admin-Token`) |
| `CORS_ORIGINS` | قائمة مفصولة بفواصل، الافتراضي `*` |

## أهم الـ endpoints
`GET /api/places` · `GET /api/places/{id}` · `POST /api/plan` · `GET /api/travel` ·
`GET /api/categories` · `GET /api/governorates` · `POST /api/suggestions` · `POST /api/places/{id}/reports`

### الإدارة (`X-Admin-Token`) — الواجهة: `/admin.html`
`GET /api/admin/stats` · `GET /api/admin/suggestions?status=` · `GET /api/admin/reports?status=` ·
`POST /api/admin/suggestions/{id}/approve` · `POST /api/admin/suggestions/{id}/reject` · `POST /api/admin/reports/{id}/resolve`

- **قبول اقتراح بيعمل مكان جديد** (`needs_review`، السعر تقديري، المنطقة = أقرب منطقة في حدود ٦ كم) ويربطه بـ `suggestion.place_id`.
- القبول محتاج تصنيف + موقع؛ لو ناقصين، الأدمن يكملهم من اللوحة (بيقبل `lat, lng` أو لينك جوجل مابس) أو في الـ body:
  `{"category_slug": "cafe", "lat": 30.06, "lng": 31.22}`.
- الاقتراح اللي اتراجع مرة مينفعش يتراجع تاني (409) — عشان ميتعملش مكان مكرر.

> بيانات الأماكن الحالية تقديرية وكلها `needs_review` لحد ما تتراجع.
> الـ smoke test بيشتغل على قاعدة بيانات مؤقتة، فمش بيلمس `ekhrog.db`.
