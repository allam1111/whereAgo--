"""Seed data: a small hand-curated Cairo/Giza starter set.

IMPORTANT: prices, hours and ratings below are rough ESTIMATES for the MVP.
Every place is created with verification_status="needs_review" and
price_is_estimate=True so the UI labels them honestly until someone verifies
them (admin review / owner claims / user reports).

Run:  python -m app.seed
"""
from datetime import datetime

from sqlalchemy import inspect, select, text

from .database import Base, SessionLocal, engine
from .models import Area, Category, Governorate, Place

GOVERNORATES = [
    # slug, ar, en, lat, lng, active
    ("cairo", "القاهرة", "Cairo", 30.0444, 31.2357, True),
    ("giza", "الجيزة", "Giza", 30.0131, 31.2089, True),
    ("alexandria", "الإسكندرية", "Alexandria", 31.2001, 29.9187, False),
]

AREAS = [
    # slug, governorate, ar, en, lat, lng, coverage
    ("downtown", "cairo", "وسط البلد", "Downtown", 30.0444, 31.2357, 40),
    ("zamalek", "cairo", "الزمالك", "Zamalek", 30.0609, 31.2194, 35),
    ("islamic-cairo", "cairo", "القاهرة الإسلامية", "Islamic Cairo", 30.0478, 31.2625, 35),
    ("heliopolis", "cairo", "مصر الجديدة", "Heliopolis", 30.0870, 31.3225, 20),
    ("nasr-city", "cairo", "مدينة نصر", "Nasr City", 30.0731, 31.3456, 20),
    ("new-cairo", "cairo", "القاهرة الجديدة", "New Cairo", 30.0292, 31.4081, 20),
    ("maadi", "cairo", "المعادي", "Maadi", 29.9602, 31.2569, 15),
    ("giza-city", "giza", "الجيزة", "Giza", 29.9870, 31.2118, 25),
    ("pyramids", "giza", "الأهرامات", "Pyramids", 29.9792, 31.1342, 30),
    ("6-october", "giza", "٦ أكتوبر", "6th of October", 29.9726, 31.0150, 15),
]

CATEGORIES = [
    # slug, ar, en, icon, typical duration (min)
    ("restaurant", "مطاعم", "Restaurants", "🍽️", 75),
    ("cafe", "كافيهات", "Cafes", "☕", 90),
    ("park", "حدائق ومتنزهات", "Parks", "🌳", 120),
    ("museum", "متاحف", "Museums", "🏛️", 120),
    ("historical", "أماكن تاريخية", "Historical sites", "🕌", 120),
    ("entertainment", "ترفيه", "Entertainment", "🎡", 150),
    ("cinema", "سينما", "Cinema", "🎬", 150),
    ("mall", "مولات", "Malls", "🛍️", 120),
    ("nile", "النيل", "Nile", "⛵", 60),
]

H = lambda a, b: {"default": [a, b]}  # noqa: E731

# slug, name_ar, name_en, category, area, lat, lng, price_level, entry_fee, avg_pp,
# hours, duration, rating, tags, pros, cons, desc
PLACES = [
    ("حديقة الأزهر", "Al-Azhar Park", "park", "islamic-cairo", 30.0399, 31.2658, 2, 30, 150,
     H("09:00", "23:00"), 150, 4.6, ["view", "family", "quiet", "romantic"],
     ["إطلالة رائعة على القاهرة القديمة", "مناسبة للعائلات"], ["مزدحمة في الإجازات"],
     "حديقة كبيرة على تل بإطلالة على القاهرة الإسلامية، فيها مطاعم وكافيهات."),
    ("المتحف المصري بالتحرير", "Egyptian Museum", "museum", "downtown", 30.0478, 31.2336, 2, 100, 100,
     H("09:00", "17:00"), 120, 4.5, ["history", "family"], ["مجموعة آثار ضخمة"], ["قد يكون مزدحماً"],
     "أقدم متحف آثار في المنطقة في ميدان التحرير."),
    ("المتحف المصري الكبير", "Grand Egyptian Museum", "museum", "pyramids", 29.9942, 31.1190, 3, 200, 250,
     H("09:00", "18:00"), 180, 4.8, ["history", "family", "modern"], ["ضخم وحديث", "بجوار الأهرامات"],
     ["يحتاج وقت طويل", "يفضل الحجز مسبقاً"], "أكبر متحف آثار في العالم لحضارة واحدة."),
    ("خان الخليلي", "Khan El-Khalili", "historical", "islamic-cairo", 30.0478, 31.2625, 1, 0, 120,
     H("10:00", "23:30"), 120, 4.4, ["shopping", "history", "street_food"], ["أجواء شرقية", "مجاني الدخول"],
     ["زحمة", "يحتاج مساومة"], "سوق تاريخي عريق مليان محلات هدايا وكافيهات."),
    ("شارع المعز", "Al-Muizz Street", "historical", "islamic-cairo", 30.0517, 31.2615, 1, 0, 80,
     H("09:00", "22:00"), 120, 4.7, ["history", "walk", "photography"], ["أكبر تجمع آثار إسلامية", "ممتاز للمشي"],
     ["الحر صيفاً"], "شارع تاريخي مفتوح للمشي فيه مساجد وقصور تاريخية."),
    ("قلعة صلاح الدين", "Citadel of Saladin", "historical", "islamic-cairo", 30.0287, 31.2611, 2, 100, 100,
     H("08:00", "17:00"), 150, 4.6, ["history", "view", "family"], ["إطلالة على القاهرة", "مسجد محمد علي"],
     ["مساحة كبيرة للمشي"], "قلعة من العصور الوسطى فيها مساجد ومتاحف."),
    ("برج القاهرة", "Cairo Tower", "historical", "zamalek", 30.0459, 31.2243, 2, 200, 250,
     H("09:00", "00:00"), 60, 4.3, ["view", "romantic", "nile_view"], ["إطلالة 360 على القاهرة"], ["التذكرة غالية نسبياً"],
     "برج بإطلالة بانورامية على القاهرة والنيل."),
    ("أهرامات الجيزة", "Giza Pyramids", "historical", "pyramids", 29.9792, 31.1342, 3, 200, 300,
     H("08:00", "17:00"), 180, 4.7, ["history", "family", "photography"], ["من عجائب الدنيا"],
     ["مساومة الباعة", "حر شديد صيفاً"], "المنطقة الأثرية الأشهر في مصر."),
    ("حديقة الأورمان", "Orman Garden", "park", "giza-city", 30.0289, 31.2112, 1, 10, 60,
     H("09:00", "17:00"), 90, 4.2, ["family", "quiet", "budget"], ["رخيصة", "هادية"], ["مساحتها أصغر من المتوقع"],
     "حديقة نباتية قديمة في الجيزة."),
    ("قصر المنيل", "Manial Palace", "museum", "giza-city", 30.0262, 31.2253, 2, 100, 120,
     H("09:00", "16:00"), 90, 4.3, ["history", "photography"], ["عمارة مميزة"], ["أوقات محدودة"],
     "قصر وحديقة على جزيرة الروضة بتصميم مميز."),
    ("مطعم فلفلة", "Felfela", "restaurant", "downtown", 30.0477, 31.2398, 1, None, 120,
     H("08:00", "00:00"), 60, 4.1, ["egyptian", "budget", "family"], ["أكل مصري تقليدي", "أسعار معقولة"], ["مزدحم"],
     "مطعم مصري تقليدي شهير في وسط البلد."),
    ("أبو السيد", "Abou El Sid", "restaurant", "zamalek", 30.0620, 31.2203, 3, None, 450,
     H("12:00", "01:00"), 90, 4.4, ["egyptian", "romantic", "nile_view"], ["أكل مصري بأجواء شيك"], ["غالي نسبياً", "يفضل الحجز"],
     "مطعم مصري بديكور أنيق في الزمالك."),
    ("مقهى الفيشاوي", "El Fishawy Cafe", "cafe", "islamic-cairo", 30.0476, 31.2627, 1, None, 70,
     H("00:00", "23:59"), 90, 4.3, ["history", "shisha", "budget"], ["مقهى تاريخي", "مفتوح ٢٤ ساعة"], ["زحمة وهزهزة الباعة"],
     "مقهى عريق في خان الخليلي."),
    ("كافيه ريش", "Cafe Riche", "cafe", "downtown", 30.0468, 31.2385, 2, None, 150,
     H("10:00", "23:00"), 75, 4.2, ["history", "culture", "quiet"], ["تاريخي وثقافي"], ["مكان صغير"],
     "مقهى ثقافي تاريخي في وسط البلد."),
    ("سيتي ستارز", "City Stars", "mall", "nasr-city", 30.0731, 31.3456, 3, None, 300,
     H("10:00", "00:00"), 180, 4.4, ["family", "cinema", "shopping", "food_court"], ["كل حاجة في مكان واحد"], ["زحمة ويكند"],
     "من أكبر المولات في القاهرة، فيها سينما وأكل ومحلات."),
    ("كايرو فيستيفال سيتي", "Cairo Festival City", "mall", "new-cairo", 30.0292, 31.4081, 3, None, 350,
     H("10:00", "00:00"), 180, 4.4, ["family", "shopping", "food_court"], ["مساحة كبيرة ومنوعة"], ["بعيد عن وسط البلد"],
     "مول كبير في التجمع الخامس."),
    ("مول مصر", "Mall of Egypt", "mall", "6-october", 29.9726, 31.0150, 3, None, 350,
     H("10:00", "00:00"), 180, 4.4, ["family", "shopping", "entertainment"], ["فيه ملاهي داخلية"], ["بعيد"],
     "مول ضخم في ٦ أكتوبر فيه ترفيه وسينما."),
    ("ميري لاند", "Merryland Park", "park", "heliopolis", 30.0903, 31.3228, 2, 30, 150,
     H("10:00", "22:00"), 150, 4.0, ["family", "kids", "budget"], ["مناسبة للأطفال"], ["مزدحمة في العطلات"],
     "حديقة عائلية في مصر الجديدة."),
    ("فلوكة على النيل - جاردن سيتي", "Felucca ride at Garden City", "nile", "downtown", 30.0345, 31.2308, 1, None, 60,
     H("10:00", "00:00"), 60, 4.5, ["nile_view", "romantic", "budget"], ["تجربة النيل الكلاسيكية", "رخيصة"], ["السعر بالمساومة"],
     "رحلة فلوكة قصيرة على النيل."),
    ("كورنيش المعادي", "Maadi Corniche", "nile", "maadi", 29.9602, 31.2569, 1, 0, 40,
     H("00:00", "23:59"), 60, 4.0, ["nile_view", "walk", "budget"], ["مجاني", "هادي"], ["الإضاءة ضعيفة في أجزاء"],
     "كورنيش للمشي ومشاهدة النيل في المعادي."),
]


def migrate() -> None:
    """Tiny additive migrations for DBs created before a column existed.

    create_all() only creates missing tables, never missing columns. Once the
    schema grows further this should move to Alembic.
    """
    cols = {c["name"] for c in inspect(engine).get_columns("suggestions")}
    if "place_id" not in cols:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE suggestions ADD COLUMN place_id INTEGER REFERENCES places(id)"))
        print("Migrated: suggestions.place_id")


def run() -> None:
    Base.metadata.create_all(engine)
    migrate()
    with SessionLocal() as db:
        if db.scalar(select(Governorate.id).limit(1)):
            print("Database already seeded — skipping.")
            return

        govs = {}
        for slug, ar, en, lat, lng, active in GOVERNORATES:
            g = Governorate(slug=slug, name_ar=ar, name_en=en, lat=lat, lng=lng, is_active=active)
            db.add(g)
            govs[slug] = g

        areas = {}
        for slug, gov, ar, en, lat, lng, cov in AREAS:
            a = Area(slug=slug, governorate=govs[gov], name_ar=ar, name_en=en, lat=lat, lng=lng, coverage=cov)
            db.add(a)
            areas[slug] = a

        cats = {}
        for i, (slug, ar, en, icon, dur) in enumerate(CATEGORIES):
            c = Category(slug=slug, name_ar=ar, name_en=en, icon=icon, sort_order=i, typical_duration_min=dur)
            db.add(c)
            cats[slug] = c

        now = datetime.utcnow()
        for (name_ar, name_en, cat, area, lat, lng, level, fee, avg, hours, dur, rating,
             tags, pros, cons, desc) in PLACES:
            db.add(Place(
                name_ar=name_ar, name_en=name_en, description=desc,
                category=cats[cat], area=areas[area], lat=lat, lng=lng,
                price_level=level, entry_fee=fee, avg_cost_per_person=avg,
                price_note="سعر تقديري — راجع المكان قبل الذهاب",
                price_is_estimate=True, price_updated_at=now,
                opening_hours=hours, typical_duration_min=dur,
                rating=rating, rating_source="curated",
                tags=tags, pros=pros, cons=cons,
                source="curated", license="ours",
                verification_status="needs_review",
            ))
        db.commit()
        print(f"Seeded {len(GOVERNORATES)} governorates, {len(AREAS)} areas, "
              f"{len(CATEGORIES)} categories, {len(PLACES)} places.")


if __name__ == "__main__":
    run()
