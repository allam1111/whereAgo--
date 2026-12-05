import time
import re
import math
import urllib.parse
import requests
from typing import List, Dict, Callable, Optional, Tuple
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By

class GoogleMapsScraper:
    def __init__(self, headless: bool = True):
        self.headless = headless
        self.driver = None
        self.stop_requested = False

    def _init_driver(self):
        options = Options()
        if self.headless:
            options.add_argument("--headless=new")
        options.add_argument("--disable-gpu")
        options.add_argument("--no-sandbox")
        options.add_argument("--disable-dev-shm-usage")
        options.add_argument("--window-size=1920,1080")
        options.add_argument("--lang=ar")
        options.add_argument("--disable-notifications")
        options.add_argument("--blink-settings=imagesEnabled=false") # تسريع التصفح بعدم تحميل الصور الثقيلة
        options.add_argument("user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
        
        self.driver = webdriver.Chrome(options=options)
        self.driver.set_page_load_timeout(20)

    def _ensure_driver(self):
        if self.driver is not None:
            try:
                _ = self.driver.current_url
                return
            except Exception:
                self.close()
        self._init_driver()

    def stop(self):
        self.stop_requested = True

    def _clean_image_url(self, url: str) -> str:
        u = (url or "").strip()
        if not u or u.startswith("data:") or "gstatic.com/images/icons" in u:
            return ""
        low = u.lower()
        # Reject Google reviewer profile avatars & small user icons
        if "googleusercontent.com/a/" in low or "googleusercontent.com/a-/" in low or "ggpht.com" in low:
            return ""
        if re.search(r"=s(?:24|32|36|40|44|48|64)\b", low):
            return ""
        if "googleusercontent.com" in u:
            u = re.sub(r"=w\d+-h\d+[^&]*", "=w800-h600-k-no", u)
            u = re.sub(r"=s\d+[^&]*", "=w800-h600-k-no", u)
        return u

    def _extract_price_from_text(self, text: str) -> int:
        if not text:
            return 0
        # Normalize Arabic-Indic digits to Western digits
        trans = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")
        t = text.translate(trans)
        # Match ranges like "200–400 ج.م." or "100-200 EGP" or "150 ج"
        m_range = re.search(r"(\d{2,4})\s*[–\-~]\s*(\d{2,4})\s*(?:ج\.?م|جنيه|egp|ج\b)", t, re.IGNORECASE)
        if m_range:
            low, high = int(m_range.group(1)), int(m_range.group(2))
            return int(round((low + high) / 2.0))
        m_single = re.search(r"(\d{2,4})\s*\+?\s*(?:ج\.?م|جنيه|egp)", t, re.IGNORECASE)
        if m_single:
            return int(m_single.group(1))
        # Match Google Maps $, $$, $$$, $$$$ or £ tiers
        m_tier = re.search(r"(?:^|[\s·(])([$£]{1,4})(?:$|[\s·)])", t)
        if m_tier:
            tier_len = len(m_tier.group(1))
            return {1: 90, 2: 200, 3: 400, 4: 700}.get(tier_len, 0)
        return 0

    def _extract_coords(self, url: str):
        lat, lng = "", ""
        if not url:
            return lat, lng
        # Pattern 1: @30.0444,31.2357
        at_match = re.search(r'@(-?\d+\.\d+),(-?\d+\.\d+)', url)
        if at_match:
            return at_match.group(1), at_match.group(2)
        # Pattern 2: !3d30.0444!4d31.2357
        d_match = re.search(r'!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)', url)
        if d_match:
            return d_match.group(1), d_match.group(2)
        return lat, lng

    def _clean_phone(self, raw: str) -> str:
        if not raw:
            return ""
        # Remove directional/invisible marks and non-phone labels
        cleaned = re.sub(r'[\u200e\u200f\u202a-\u202e]', '', raw)
        cleaned = re.sub(r'^(الهاتف|رقم الهاتف|Phone|Tel)\s*[:：]?\s*', '', cleaned, flags=re.IGNORECASE).strip()
        # Keep only valid phone characters (+, digits, spaces, dashes)
        match = re.search(r'(\+?\d[\d\s\-]{6,16}\d)', cleaned)
        if not match:
            return ""
        num = re.sub(r'[\s\-]+', '', match.group(1))
        # Normalize +20 / 0020 to local Egyptian format if applicable, or keep clean
        if num.startswith("0020"):
            num = "0" + num[4:]
        elif num.startswith("+20") and len(num) >= 12:
            num = "0" + num[3:]
        return num

    def _extract_phone_from_text(self, text: str) -> str:
        if not text:
            return ""
        normalized = re.sub(r'[\u200e\u200f\u202a-\u202e]', '', text)
        patterns = [
            r'(\+?20[\s\-]?1[0125][\s\-]?\d{4}[\s\-]?\d{4})',
            r'(01[0125][\s\-]?\d{4}[\s\-]?\d{4})',
            r'(01[0125]\d{8})',
            r'(0[2-9][\s\-]?\d{7,8})',
            r'(\+?20[\s\-]?[2-9]\d{7,8})',
            r'\b(19\d{3})\b',
        ]
        for pat in patterns:
            m = re.search(pat, normalized)
            if m:
                cleaned = self._clean_phone(m.group(1))
                if cleaned:
                    return cleaned
        return ""

    def _extract_phone_and_website_from_detail(self, prev_phone: str = "") -> tuple[str, str]:
        phone = prev_phone
        website = ""

        # 1. Fastest & most reliable: data-item-id="phone:tel:..."
        if not phone:
            try:
                tel_btns = self.driver.find_elements(By.CSS_SELECTOR, 'button[data-item-id^="phone:tel:"]')
                for btn in tel_btns:
                    item_id = btn.get_attribute("data-item-id") or ""
                    if item_id.startswith("phone:tel:"):
                        phone = self._clean_phone(item_id.replace("phone:tel:", ""))
                        if phone:
                            break
            except Exception:
                pass

        # 2. Direct tel: links
        if not phone:
            try:
                tel_links = self.driver.find_elements(By.CSS_SELECTOR, 'a[href^="tel:"]')
                for lnk in tel_links:
                    href = lnk.get_attribute("href") or ""
                    phone = self._clean_phone(href.replace("tel:", ""))
                    if phone:
                        break
            except Exception:
                pass

        # 3. aria-label or inner Io6YTe text on phone buttons
        if not phone:
            try:
                phone_btns = self.driver.find_elements(
                    By.XPATH,
                    '//button[contains(@data-item-id, "phone") or contains(@aria-label, "هاتف") or contains(@aria-label, "Phone")]'
                )
                for btn in phone_btns:
                    aria = btn.get_attribute("aria-label") or ""
                    phone = self._clean_phone(aria)
                    if phone:
                        break
                    inner = btn.find_elements(By.CSS_SELECTOR, "div.Io6YTe")
                    if inner:
                        phone = self._clean_phone(inner[0].text)
                        if phone:
                            break
                    phone = self._clean_phone(btn.text)
                    if phone:
                        break
            except Exception:
                pass

        # 4. Website link
        try:
            web_links = self.driver.find_elements(
                By.XPATH,
                '//a[contains(@data-item-id, "authority") or contains(@aria-label, "موقع إلكتروني") or contains(@aria-label, "Website")]'
            )
            if web_links:
                website = web_links[0].get_attribute("href") or ""
        except Exception:
            pass

        return phone, website

    def _haversine_km(self, lat1: float, lng1: float, lat2: float, lng2: float) -> float:
        r = 6371.0
        dlat = math.radians(lat2 - lat1)
        dlng = math.radians(lng2 - lng1)
        a = (
            math.sin(dlat / 2) ** 2
            + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
        )
        return 2 * r * math.asin(math.sqrt(a))

    def get_city_center(self, city: str, gov: str) -> Optional[Tuple[float, float]]:
        """Resolve exact (lat, lng) center of the selected city/district."""
        if not city or city.startswith("جميع"):
            return None

        # 1. Try OpenStreetMap Nominatim first
        try:
            resp = requests.get(
                "https://nominatim.openstreetmap.org/search",
                params={"q": f"{city}, {gov}, Egypt", "format": "json", "limit": 1},
                headers={"User-Agent": "EgyptPlacesScraper/1.0"},
                timeout=8,
            )
            if resp.status_code == 200:
                data = resp.json()
                if data:
                    return float(data[0]["lat"]), float(data[0]["lon"])
        except Exception:
            pass

        # 2. Fallback: resolve via Google Maps place URL
        try:
            if not self.driver:
                self._init_driver()
            q = urllib.parse.quote(f"{city} {gov} مصر")
            self.driver.get(f"https://www.google.com/maps/place/{q}?hl=ar")
            time.sleep(3.0)
            lat, lng = self._extract_coords(self.driver.current_url)
            if lat and lng:
                return float(lat), float(lng)
        except Exception:
            pass

        return None

    def scrape_query(
        self,
        query: str,
        max_results: int = 0,
        progress_callback: Optional[Callable[[dict], None]] = None,
        deep_search: bool = True,
        center_coords: Optional[Tuple[float, float]] = None,
        zoom: int = 14,
        filter_center: Optional[Tuple[float, float]] = None,
        max_radius_km: float = 0.0,
        skip_names: Optional[set] = None,
        min_reviews: int = 0,
    ) -> List[Dict]:
        """
        استخراج الأماكن وتفاصيلها بسرعة فائقة من خرائط جوجل
        """
        results = []
        self.stop_requested = False
        is_unlimited = (max_results <= 0 or max_results >= 99999)
        target_count = 999999 if is_unlimited else max_results

        self._ensure_driver()

        encoded_query = urllib.parse.quote(query)
        if center_coords:
            search_url = f"https://www.google.com/maps/search/{encoded_query}/@{center_coords[0]},{center_coords[1]},{zoom}z?hl=ar"
        else:
            search_url = f"https://www.google.com/maps/search/{encoded_query}?hl=ar"

        if progress_callback:
            progress_callback({
                "status": "loading",
                "message": f"جاري الاتصال بخرائط Google والبحث عن: {query}...",
                "count": 0,
                "total": target_count if not is_unlimited else 100
            })

        try:
            self.driver.get(search_url)
            time.sleep(3.5)

            # Accept cookies if banner appears
            try:
                consent_btns = self.driver.find_elements(By.XPATH, "//button[contains(., 'قبول الكل') or contains(., 'Accept all') or contains(., 'موافق')]")
                if consent_btns:
                    consent_btns[0].click()
                    time.sleep(1)
            except Exception:
                pass

            # Locate scrollable feed
            feed = None
            for selector in ['//div[@role="feed"]', '//div[contains(@class, "m6QErb") and contains(@aria-label, "نتائج")]', '//div[contains(@class, "m6QErb")]']:
                try:
                    f = self.driver.find_element(By.XPATH, selector)
                    if f:
                        feed = f
                        break
                except Exception:
                    pass

            seen_names = set()
            scroll_count = 0
            no_new_places_count = 0
            max_empty_scrolls = 7 if deep_search else 4
            scroll_wait = 2.4 if deep_search else 1.8

            while len(results) < target_count:
                if self.stop_requested:
                    break

                # Extract all cards currently loaded in the DOM
                cards = self.driver.find_elements(By.CSS_SELECTOR, "div.Nv2PK")
                initial_seen_len = len(seen_names)

                for card in cards:
                    if self.stop_requested or (not is_unlimited and len(results) >= target_count):
                        break

                    try:
                        # Place Name
                        name_el = card.find_elements(By.CSS_SELECTOR, "div.qBF1Pd")
                        if not name_el:
                            continue
                        name = name_el[0].text.strip()
                        if not name or name in seen_names:
                            continue
                        if skip_names and name.lower() in skip_names:
                            seen_names.add(name)
                            continue

                        # Maps URL & Coords
                        link_el = card.find_elements(By.CSS_SELECTOR, "a.hfpxzc")
                        maps_url = link_el[0].get_attribute("href") if link_el else ""
                        lat, lng = self._extract_coords(maps_url)

                        # Filter out places outside the selected city radius
                        if filter_center and max_radius_km > 0 and lat and lng:
                            try:
                                dist = self._haversine_km(filter_center[0], filter_center[1], float(lat), float(lng))
                                if dist > max_radius_km:
                                    seen_names.add(name)
                                    continue
                            except Exception:
                                pass

                        # Rating
                        rating = ""
                        rating_el = card.find_elements(By.CSS_SELECTOR, "span.MW4etd")
                        if rating_el:
                            rating = rating_el[0].text.strip()

                        # Reviews count
                        reviews = ""
                        rev_el = card.find_elements(By.CSS_SELECTOR, "span.UY7F9")
                        if rev_el:
                            rev_text = rev_el[0].text.strip()
                            reviews = re.sub(r'[^\d]', '', rev_text)

                        if min_reviews > 0:
                            rev_num = int(reviews) if reviews else 0
                            if rev_num < min_reviews:
                                seen_names.add(name)
                                continue

                        # Info lines (category, address, phone)
                        info_lines = card.find_elements(By.CSS_SELECTOR, "div.W4Efsd")
                        full_info_text = " ".join([l.text.strip() for l in info_lines if l.text.strip()])

                        # Extract category (first segment usually)
                        category = ""
                        address = ""
                        phone = ""

                        if info_lines:
                            parts = full_info_text.split("·")
                            if len(parts) >= 1:
                                category = parts[0].strip()
                            if len(parts) >= 2:
                                address = parts[1].strip()

                        # Extract phone number if present in card text
                        phone = self._extract_phone_from_text(full_info_text)

                        # Clean address from hours/status words
                        address = re.sub(r'(مفتوح|مغلق|يغلق عند.*|Open|Closed).*', '', address).strip()

                        # Image URL from card thumbnail
                        image_url = ""
                        try:
                            for img_el in card.find_elements(By.CSS_SELECTOR, "img"):
                                candidate = self._clean_image_url(img_el.get_attribute("src") or "")
                                if candidate:
                                    image_url = candidate
                                    break
                        except Exception:
                            pass

                        # Price from card text
                        price_val = self._extract_price_from_text(full_info_text)

                        place_item = {
                            "name": name,
                            "category": category or "مكان",
                            "rating": rating,
                            "reviews_count": reviews,
                            "address": address or "مصر",
                            "phone": phone,
                            "website": "",
                            "maps_url": maps_url,
                            "image_url": image_url,
                            "price": price_val,
                            "lat": lat,
                            "lng": lng
                        }

                        seen_names.add(name)
                        results.append(place_item)

                        if progress_callback:
                            progress_callback({
                                "status": "loading",
                                "message": f"تم رصد {len(results)} مكان في نتائج البحث ({name})...",
                                "count": len(results),
                                "total": target_count if not is_unlimited else max(len(results), 50),
                            })

                    except Exception:
                        continue

                # Check if reached target
                if not is_unlimited and len(results) >= target_count:
                    break

                # Check if new cards were discovered (even if filtered out)
                if len(seen_names) == initial_seen_len:
                    no_new_places_count += 1
                else:
                    no_new_places_count = 0

                # Scroll down in feed
                if feed:
                    try:
                        self.driver.execute_script("arguments[0].scrollTop = arguments[0].scrollHeight", feed)
                    except Exception:
                        self.driver.execute_script("window.scrollTo(0, document.body.scrollHeight)")
                else:
                    self.driver.execute_script("window.scrollTo(0, document.body.scrollHeight)")

                time.sleep(scroll_wait)
                scroll_count += 1

                # Check end of list indicator
                try:
                    end_indicators = self.driver.find_elements(By.XPATH, "//*[contains(text(), 'نهاية القائمة') or contains(text(), 'end of the list') or contains(text(), 'لا توجد نتائج أخرى')]")
                    if end_indicators and no_new_places_count >= 2:
                        break
                except Exception:
                    pass

                # If no new places after several scrolls, we reached the actual end
                if no_new_places_count >= max_empty_scrolls:
                    break

            # Phase 2: Visit each place URL directly to extract phone, website, and full address
            total_found = len(results)
            for idx_item, place_item in enumerate(results, 1):
                if self.stop_requested:
                    break

                maps_url = place_item.get("maps_url") or ""
                if maps_url and (
                    not place_item.get("phone")
                    or not place_item.get("website")
                    or not place_item.get("image_url")
                    or not place_item.get("price")
                ):
                    try:
                        self._ensure_driver()
                        self.driver.get(maps_url)
                        for _ in range(10):
                            time.sleep(0.2)
                            if self.driver.find_elements(By.CSS_SELECTOR, '[data-item-id]'):
                                break

                        phone, website = self._extract_phone_and_website_from_detail(place_item.get("phone", ""))
                        if phone:
                            place_item["phone"] = phone
                        if website:
                            place_item["website"] = website

                        # Extract hero image if missing
                        if not place_item.get("image_url"):
                            try:
                                for img_sel in ['button.aoRNLd img', 'div.RZ66Pb img', 'img[src*="googleusercontent.com"]']:
                                    imgs = self.driver.find_elements(By.CSS_SELECTOR, img_sel)
                                    for im in imgs:
                                        cleaned_img = self._clean_image_url(im.get_attribute("src") or "")
                                        if cleaned_img:
                                            place_item["image_url"] = cleaned_img
                                            break
                                    if place_item.get("image_url"):
                                        break
                            except Exception:
                                pass

                        # Extract price if missing
                        if not place_item.get("price"):
                            try:
                                price_els = self.driver.find_elements(
                                    By.CSS_SELECTOR,
                                    'span[aria-label*="السعر"], span[aria-label*="Price"], [data-item-id*="price"], div.fontBodyMedium'
                                )
                                for pe in price_els[:8]:
                                    ptxt = (pe.get_attribute("aria-label") or pe.text or "").strip()
                                    pv = self._extract_price_from_text(ptxt)
                                    if pv > 0:
                                        place_item["price"] = pv
                                        break
                            except Exception:
                                pass

                        # Grab full address if available
                        if place_item.get("address") in ("", "مصر"):
                            addr_btns = self.driver.find_elements(By.CSS_SELECTOR, 'button[data-item-id="address"]')
                            if addr_btns:
                                addr_inner = addr_btns[0].find_elements(By.CSS_SELECTOR, "div.Io6YTe")
                                full_addr = (addr_inner[0].text if addr_inner else addr_btns[0].get_attribute("aria-label") or "").strip()
                                full_addr = re.sub(r'^(العنوان|Address)\s*[:：]?\s*', '', full_addr, flags=re.IGNORECASE).strip()
                                if full_addr:
                                    place_item["address"] = full_addr
                    except Exception:
                        pass

                if progress_callback:
                    phone_disp = place_item.get("phone") or "لا يوجد"
                    progress_callback({
                        "status": "processing",
                        "message": f"تم استخراج ({idx_item}/{total_found}): {place_item['name']} | هاتف: {phone_disp}",
                        "count": idx_item,
                        "total": total_found,
                        "current_item": place_item
                    })

        except Exception as e:
            if progress_callback:
                progress_callback({
                    "status": "error",
                    "message": f"حدث تنبيه أثناء القراءة: {str(e)}"
                })

        return results

    def close(self):
        if self.driver:
            try:
                self.driver.quit()
            except Exception:
                pass
            self.driver = None
