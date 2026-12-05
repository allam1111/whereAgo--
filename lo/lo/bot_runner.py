import os
import sys
import time
import webbrowser
import subprocess
import threading
import requests
from datetime import datetime

# Base directory
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SERVER_HOST = "localhost"
SERVER_PORT = 8585
SERVER_URL = f"http://{SERVER_HOST}:{SERVER_PORT}"
APP_URL = f"{SERVER_URL}/maps"

def is_server_running():
    try:
        r = requests.get(f"{SERVER_URL}/api/locations", timeout=2)
        return r.status_code == 200
    except Exception:
        return False

def start_server_background():
    """تشغيل خادم الويب في عملية منفصلة"""
    print("[بوت] جاري فحص حالة خادم الويب...")
    if is_server_running():
        print("[بوت] خادم الويب يعمل بالفعل على:", SERVER_URL)
        return None

    print("[بوت] جاري إطلاق خادم الويب (FastAPI / Uvicorn)...")
    cmd = [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8585"]
    proc = subprocess.Popen(cmd, cwd=BASE_DIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    
    # Wait for server to be ready
    for _ in range(15):
        time.sleep(1)
        if is_server_running():
            print("[بوت] تم تشغيل الخادم بنجاح وجاهز لاستقبال الأوامر!")
            return proc
    
    print("[بوت] تم بدء التشغيل، جاري المتابعة...")
    return proc

def open_browser():
    """فتح لوحة التحكم في المتصفح"""
    print(f"[بوت] فتح لوحة التحكم البيضاء (White Mode) في المتصفح: {APP_URL}")
    webbrowser.open(APP_URL)

def run_quick_scrape():
    """تشغيل استخراج فوري من خلال البوت"""
    if not is_server_running():
        print("[خطأ] الخادم غير متصل. يرجى تشغيل الخادم أولاً.")
        return

    print("\n--- [بوت الاستخراج السريع] ---")
    gov = input("اكتب اسم المحافظة (مثال: القاهرة): ").strip() or "القاهرة"
    city = input("اكتب اسم المدينة أو الحي (مثال: المعادي أو مدينة نصر): ").strip() or "المعادي"
    
    print("\nاختر الفئات (مفصولة بفواصل):")
    print("1: كافيهات ومقاهي | 2: مطاعم | 3: مولات ومراكز تسوق | 4: محلات ملابس")
    cat_input = input("أدخل الأرقام أو أسماء الفئات (افتراضي 1,2): ").strip() or "1,2"
    
    cat_map = {
        "1": "كافيهات ومقاهي",
        "2": "مطاعم",
        "3": "مولات ومراكز تسوق",
        "4": "محلات ملابس وموضة"
    }
    
    selected_cats = []
    for c in cat_input.split(","):
        c = c.strip()
        if c in cat_map:
            selected_cats.append(cat_map[c])
        elif c:
            selected_cats.append(c)

    limit = input("الحد الأقصى لكل فئة (افتراضي 5 أماكن للتجربة السريعة): ").strip() or "5"
    try:
        limit_val = int(limit)
    except ValueError:
        limit_val = 5

    payload = {
        "governorate": gov,
        "city": city,
        "categories": selected_cats,
        "max_per_category": limit_val
    }

    print(f"\n[بوت] جاري إرسال أمر الاستخراج لـ: {city} - {gov} للفئات: {selected_cats}...")
    try:
        res = requests.post(f"{SERVER_URL}/api/scrape/start", json=payload)
        if res.status_code == 200:
            print("[بوت] بدأت المهمة بنجاح! جاري متابعة التقدم لحظياً...\n")
            
            last_msg = ""
            while True:
                time.sleep(2)
                st = requests.get(f"{SERVER_URL}/api/scrape/status").json()
                msg = st.get("message", "")
                pct = st.get("progress_percent", 0)
                tot = st.get("total_extracted", 0)
                
                if msg != last_msg:
                    print(f"[{pct}%] {msg} (تم استخراج: {tot} مكان)")
                    last_msg = msg

                if not st.get("is_running", False):
                    print("\n[بوت] اكتملت المهمة!")
                    if st.get("last_exported_filename"):
                        print(f"[بوت] تم حفظ ملف الإكسيل باسم: {st['last_exported_filename']}")
                        print(f"[بوت] مسار الملفات: {os.path.join(BASE_DIR, 'data', 'exports')}")
                    break
        else:
            print("[خطأ في الاستخراج]:", res.text)
    except Exception as e:
        print("[خطأ أثناء الاتصال]:", e)

def open_exports_folder():
    """فتح مجلد ملفات الإكسيل في مستكشف ويندوز"""
    exports_dir = os.path.join(BASE_DIR, "data", "exports")
    os.makedirs(exports_dir, exist_ok=True)
    print(f"[بوت] جاري فتح مجلد الإكسيل: {exports_dir}")
    os.startfile(exports_dir)

def main_menu():
    print("""
==========================================================
   🤖 بوت التشغيل والتحكم التلقائي (Egypt Places Bot)
==========================================================
 1. 🚀 تشغيل الخادم وفتح لوحة التحكم بالمتصفح
 2. ⚡ استخراج سريع ومباشر من خلال البوت
 3. 📂 فتح مجلد ملفات الإكسيل المستخرجة
 4. 🌐 فتح لوحة التحكم بالمتصفح فقط
 5. ❌ إيقاف وإنهاء
==========================================================
    """)

    # Auto start server on launch
    start_server_background()

    while True:
        try:
            choice = input("\nاختر رقم العملية (1-5): ").strip()
            if choice == "1":
                start_server_background()
                open_browser()
            elif choice == "2":
                run_quick_scrape()
            elif choice == "3":
                open_exports_folder()
            elif choice == "4":
                open_browser()
            elif choice == "5":
                print("[بوت] تم إنهاء البوت. مع السلامة!")
                break
            else:
                print("خيار غير صالح، يرجى كتابة رقم من 1 إلى 5.")
        except KeyboardInterrupt:
            print("\n[بوت] تم الإنهاء.")
            break

if __name__ == "__main__":
    main_menu()

