"""
Telegram Bot for Egypt Google Maps Places Scraper
------------------------------------------------
يتيح لك هذا البوت التحكم في الأداة من هاتفك عبر تيليجرام:
1. إرسال اسم المدينة والمحافظة والفئة المراد استخراجها.
2. يقوم البوت بالبحث في Google Maps واستخراج كافة التفاصيل.
3. يقوم البوت بإرسال ملف الإكسيل (.xlsx) المنسق مباشرة إلى المحادثة على تيليجرام!

طريقة الاستخدام:
1. أنشئ بوتاً جديداً من BotFather في تيليجرام واحصل على الـ Token.
2. ضع التوكن في المتغير TELEGRAM_BOT_TOKEN بالأسفل.
3. شغل السكربت: python telegram_bot.py
"""

import os
import sys
import time
import requests

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "ضع_توكن_بوت_تيليجرام_هنا")
SERVER_URL = "http://127.0.0.1:8585"

def send_telegram_msg(chat_id, text):
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    requests.post(url, json={"chat_id": chat_id, "text": text})

def send_telegram_file(chat_id, filepath, caption=""):
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendDocument"
    with open(filepath, "rb") as f:
        requests.post(url, data={"chat_id": chat_id, "caption": caption}, files={"document": f})

def handle_updates():
    if TELEGRAM_BOT_TOKEN == "ضع_توكن_بوت_تيليجرام_هنا":
        print("[تنبيه] يرجى وضع التوكن الخاص ببوتك من @BotFather في الملف telegram_bot.py")
        return

    print("[بوت تيليجرام] متصل وجاهز لاستقبال الأوامر...")
    offset = 0
    while True:
        try:
            url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/getUpdates?offset={offset}&timeout=30"
            res = requests.get(url, timeout=35).json()
            if not res.get("ok"):
                time.sleep(3)
                continue

            for item in res.get("result", []):
                offset = item["update_id"] + 1
                msg = item.get("message", {})
                chat_id = msg.get("chat", {}).get("id")
                text = msg.get("text", "").strip()

                if not text or not chat_id:
                    continue

                if text.startswith("/start") or text.startswith("/help"):
                    welcome_msg = (
                        "👋 أهلاً بك في بوت مستخرج أماكن مصر من Google Maps!\n\n"
                        "للبدء في الاستخراج، أرسل رسالة بالصيغة التالية:\n"
                        "`/get المحافظة, المدينة, الفئة`\n\n"
                        "مثال:\n"
                        "`/get القاهرة, المعادي, كافيهات ومقاهي`\n"
                        "`/get الجيزة, الشيخ زايد, مطاعم`\n\n"
                        "سيقوم البوت باستخراج الأماكن وتنسيقها في إكسيل وإرسال الملف لك هنا مباشرة! 🚀"
                    )
                    send_telegram_msg(chat_id, welcome_msg)

                elif text.startswith("/get"):
                    parts = text.replace("/get", "").strip().split(",")
                    if len(parts) < 2:
                        send_telegram_msg(chat_id, "⚠️ يرجى إدخال: المحافظة, المدينة, الفئة (مفصولة بفاصلة).")
                        continue

                    gov = parts[0].strip()
                    city = parts[1].strip()
                    cat = parts[2].strip() if len(parts) > 2 else "كافيهات ومقاهي"

                    send_telegram_msg(chat_id, f"⏳ جاري بدء الاستخراج لـ ({cat}) في {city} - {gov} من Google Maps...")

                    payload = {
                        "governorate": gov,
                        "city": city,
                        "categories": [cat],
                        "max_per_category": 10
                    }

                    r = requests.post(f"{SERVER_URL}/api/scrape/start", json=payload)
                    if r.status_code == 200:
                        # Monitor progress
                        while True:
                            time.sleep(3)
                            st = requests.get(f"{SERVER_URL}/api/scrape/status").json()
                            if not st.get("is_running"):
                                filename = st.get("last_exported_filename")
                                if filename:
                                    fpath = os.path.join(os.path.dirname(__file__), "data", "exports", filename)
                                    send_telegram_file(chat_id, fpath, f"✅ تم استخراج {st.get('total_extracted', 0)} مكان بنجاح!")
                                else:
                                    send_telegram_msg(chat_id, "⚠️ لم يتم العثور على أماكن في هذه المنطقة.")
                                break
                    else:
                        send_telegram_msg(chat_id, "❌ خطأ في بدء الاستخراج، تأكد من تشغيل السيرفر الرئيسي.")

        except Exception as e:
            time.sleep(5)

if __name__ == "__main__":
    handle_updates()

