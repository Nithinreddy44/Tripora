"""
Queries Wikipedia REST API + Wikimedia Commons imageinfo API to fetch genuine,
properly licensed destination & landmark photographs with creator, licence,
and source URL metadata. Verifies every image URL returns HTTP 200 image/*.
"""

from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

USER_AGENT = "TriporaTravelAtlas/1.0 (https://tripora-snowy-nu.vercel.app; contact@tripora.app)"
VERIFIED_DATE = date.today().isoformat()

# Exact Wikipedia article titles for every destination & country
TARGETS: dict[str, dict[str, str]] = {
    # --- Core Seeded Destinations ---
    "rameswaram-india": {"wiki": "Ramanathaswamy_Temple", "label": "Ramanathaswamy Temple, Rameswaram", "country": "India", "region": "Tamil Nadu", "city": "Rameswaram"},
    "jaipur-india": {"wiki": "Hawa_Mahal", "label": "Hawa Mahal, Jaipur", "country": "India", "region": "Rajasthan", "city": "Jaipur"},
    "varanasi-india": {"wiki": "Dashashwamedh_Ghat", "label": "Dashashwamedh Ghat, Varanasi", "country": "India", "region": "Uttar Pradesh", "city": "Varanasi"},
    "munnar-kerala-india": {"wiki": "Munnar", "label": "Tea plantations in Munnar, Kerala", "country": "India", "region": "Kerala", "city": "Munnar"},
    "goa-india": {"wiki": "Palolem_Beach", "label": "Palolem Beach, Goa", "country": "India", "region": "Goa", "city": "Canacona"},
    "hyderabad-india": {"wiki": "Charminar", "label": "Charminar, Hyderabad", "country": "India", "region": "Telangana", "city": "Hyderabad"},
    "hampi-india": {"wiki": "Hampi", "label": "Virupaksha Temple & Stone Chariot, Hampi", "country": "India", "region": "Karnataka", "city": "Hampi"},
    "coorg-india": {"wiki": "Abbey_Falls", "label": "Abbey Falls, Kodagu (Coorg)", "country": "India", "region": "Karnataka", "city": "Madikeri"},
    "rishikesh-india": {"wiki": "Lakshman_Jhula", "label": "Lakshman Jhula & Ganga, Rishikesh", "country": "India", "region": "Uttarakhand", "city": "Rishikesh"},
    "manali-india": {"wiki": "Solang_Valley", "label": "Solang Valley, Manali", "country": "India", "region": "Himachal Pradesh", "city": "Manali"},
    "andaman-havelock-india": {"wiki": "Radhanagar_Beach", "label": "Radhanagar Beach, Havelock Island", "country": "India", "region": "Andaman and Nicobar Islands", "city": "Swaraj Dweep"},
    "tirupati-india": {"wiki": "Venkateswara_Temple,_Tirumala", "label": "Tirumala Venkateswara Temple, Tirupati", "country": "India", "region": "Andhra Pradesh", "city": "Tirupati"},
    "araku-vizag-india": {"wiki": "Araku_Valley", "label": "Araku Valley & Eastern Ghats, Andhra Pradesh", "country": "India", "region": "Andhra Pradesh", "city": "Araku"},

    # --- India Expansion (28 States & 8 UTs) ---
    "vijayawada-amaravati-india": {"wiki": "Prakasam_Barrage", "label": "Prakasam Barrage & Krishna River, Vijayawada", "country": "India", "region": "Andhra Pradesh", "city": "Vijayawada"},
    "srisailam-india": {"wiki": "Mallikarjuna_Temple,_Srisailam", "label": "Mallikarjuna Jyotirlinga Temple, Srisailam", "country": "India", "region": "Andhra Pradesh", "city": "Srisailam"},
    "warangal-ramappa-india": {"wiki": "Ramappa_Temple", "label": "Kakatiya Rudreshwara (Ramappa) Temple", "country": "India", "region": "Telangana", "city": "Mulugu"},
    "tawang-india": {"wiki": "Tawang_Monastery", "label": "Tawang Monastery, Arunachal Pradesh", "country": "India", "region": "Arunachal Pradesh", "city": "Tawang"},
    "guwahati-kaziranga-india": {"wiki": "Kaziranga_National_Park", "label": "Kaziranga National Park, Assam", "country": "India", "region": "Assam", "city": "Kaziranga"},
    "bodh-gaya-nalanda-india": {"wiki": "Mahabodhi_Temple", "label": "Mahabodhi Temple, Bodh Gaya", "country": "India", "region": "Bihar", "city": "Bodh Gaya"},
    "jagdalpur-bastar-india": {"wiki": "Chitrakote_Falls", "label": "Chitrakote Falls, Bastar", "country": "India", "region": "Chhattisgarh", "city": "Jagdalpur"},
    "kutch-gir-somnath-india": {"wiki": "Rann_of_Kutch", "label": "Great Rann of Kutch, Gujarat", "country": "India", "region": "Gujarat", "city": "Bhuj"},
    "kurukshetra-pinjore-india": {"wiki": "Brahma_Sarovar", "label": "Brahma Sarovar, Kurukshetra", "country": "India", "region": "Haryana", "city": "Kurukshetra"},
    "deoghar-ranchi-india": {"wiki": "Baidyanath_Temple", "label": "Baidyanath Jyotirlinga Temple, Deoghar", "country": "India", "region": "Jharkhand", "city": "Deoghar"},
    "khajuraho-ujjain-india": {"wiki": "Khajuraho_Group_of_Monuments", "label": "Khajuraho Group of Monuments", "country": "India", "region": "Madhya Pradesh", "city": "Khajuraho"},
    "mumbai-ajanta-ellora-india": {"wiki": "Ajanta_Caves", "label": "Ajanta Caves, Maharashtra", "country": "India", "region": "Maharashtra", "city": "Chhatrapati Sambhajinagar"},
    "imphal-loktak-india": {"wiki": "Loktak_Lake", "label": "Loktak Lake phumdis, Manipur", "country": "India", "region": "Manipur", "city": "Moirang"},
    "shillong-cherrapunji-india": {"wiki": "Nohkalikai_Falls", "label": "Nohkalikai Falls, Cherrapunji", "country": "India", "region": "Meghalaya", "city": "Sohra"},
    "aizawl-reiek-india": {"wiki": "Aizawl", "label": "Aizawl hillside skyline, Mizoram", "country": "India", "region": "Mizoram", "city": "Aizawl"},
    "kohima-dzukou-india": {"wiki": "Dz%C3%BCkou_Valley", "label": "Dzükou Valley, Nagaland", "country": "India", "region": "Nagaland", "city": "Kohima"},
    "puri-konark-chilika-india": {"wiki": "Konark_Sun_Temple", "label": "Konark Sun Temple, Odisha", "country": "India", "region": "Odisha", "city": "Konark"},
    "amritsar-india": {"wiki": "Golden_Temple", "label": "Harmandir Sahib (Golden Temple), Amritsar", "country": "India", "region": "Punjab", "city": "Amritsar"},
    "gangtok-tsomgo-india": {"wiki": "Lake_Tsomgo", "label": "Tsomgo (Changu) Lake, Sikkim", "country": "India", "region": "Sikkim", "city": "Gangtok"},
    "agartala-unakoti-india": {"wiki": "Ujjayanta_Palace", "label": "Ujjayanta Palace, Agartala", "country": "India", "region": "Tripura", "city": "Agartala"},
    "darjeeling-kolkata-india": {"wiki": "Victoria_Memorial,_Kolkata", "label": "Victoria Memorial, Kolkata", "country": "India", "region": "West Bengal", "city": "Kolkata"},
    "chandigarh-india": {"wiki": "Rock_Garden_of_Chandigarh", "label": "Rock Garden of Chandigarh", "country": "India", "region": "Chandigarh", "city": "Chandigarh"},
    "daman-diu-india": {"wiki": "Diu_Fort", "label": "Diu Fort, Dadra & Nagar Haveli and Daman & Diu", "country": "India", "region": "Dadra and Nagar Haveli and Daman and Diu", "city": "Diu"},
    "new-delhi-india": {"wiki": "India_Gate", "label": "India Gate, New Delhi", "country": "India", "region": "Delhi", "city": "New Delhi"},
    "srinagar-gulmarg-india": {"wiki": "Dal_Lake", "label": "Dal Lake, Srinagar", "country": "India", "region": "Jammu and Kashmir", "city": "Srinagar"},
    "leh-pangong-india": {"wiki": "Pangong_Tso", "label": "Pangong Tso, Ladakh", "country": "India", "region": "Ladakh", "city": "Leh"},
    "agatti-bangaram-india": {"wiki": "Agatti_Island", "label": "Agatti Island lagoon, Lakshadweep", "country": "India", "region": "Lakshadweep", "city": "Agatti"},
    "puducherry-india": {"wiki": "Pondicherry", "label": "Puducherry Promenade & White Town", "country": "India", "region": "Puducherry", "city": "Puducherry"},

    # --- Shirdi & Nearby ---
    "shirdi-india": {"wiki": "Shirdi", "label": "Shri Sai Baba Samadhi Mandir, Shirdi", "country": "India", "region": "Maharashtra", "city": "Shirdi"},
    "shani-shingnapur-india": {"wiki": "Shani_Shingnapur", "label": "Shani Shingnapur Temple, Ahilyanagar", "country": "India", "region": "Maharashtra", "city": "Shani Shingnapur"},
    "nashik-trimbakeshwar-india": {"wiki": "Trimbakeshwar_Shiva_Temple", "label": "Trimbakeshwar Jyotirlinga Temple, Nashik", "country": "India", "region": "Maharashtra", "city": "Trimbak"},

    # --- International Destinations ---
    "kyoto-japan": {"wiki": "Kinkaku-ji", "label": "Kinkaku-ji (Golden Pavilion), Kyoto", "country": "Japan", "region": "Asia", "city": "Kyoto"},
    "bali-indonesia": {"wiki": "Tanah_Lot", "label": "Tanah Lot sea temple, Bali", "country": "Indonesia", "region": "Asia", "city": "Bali"},
    "singapore-city": {"wiki": "Marina_Bay_Sands", "label": "Marina Bay Sands & Gardens by the Bay, Singapore", "country": "Singapore", "region": "Asia", "city": "Singapore"},
    "amalfi-coast-italy": {"wiki": "Positano", "label": "Positano on the Amalfi Coast, Italy", "country": "Italy", "region": "Europe", "city": "Positano"},
    "paris-france": {"wiki": "Paris", "label": "Eiffel Tower & Champ de Mars, Paris", "country": "France", "region": "Europe", "city": "Paris"},
    "swiss-alps-interlaken": {"wiki": "Interlaken", "label": "Interlaken & Jungfrau Alps, Switzerland", "country": "Switzerland", "region": "Europe", "city": "Interlaken"},
    "cairo-giza-egypt": {"wiki": "Great_Pyramid_of_Giza", "label": "Great Pyramid of Giza, Egypt", "country": "Egypt", "region": "Africa", "city": "Giza"},
    "cape-town-south-africa": {"wiki": "Table_Mountain", "label": "Table Mountain, Cape Town", "country": "South Africa", "region": "Africa", "city": "Cape Town"},
    "petra-jordan": {"wiki": "Petra", "label": "Al-Khazneh (The Treasury), Petra", "country": "Jordan", "region": "Middle East", "city": "Wadi Musa"},
    "new-york-city-usa": {"wiki": "Statue_of_Liberty", "label": "Statue of Liberty & Manhattan, New York", "country": "United States", "region": "North America", "city": "New York City"},
    "cusco-machu-picchu-peru": {"wiki": "Machu_Picchu", "label": "Machu Picchu, Peru", "country": "Peru", "region": "South America", "city": "Cusco"},
    "queenstown-new-zealand": {"wiki": "Queenstown,_New_Zealand", "label": "Queenstown & Lake Wakatipu, New Zealand", "country": "New Zealand", "region": "Oceania", "city": "Queenstown"},
    "bangkok-phuket-thailand": {"wiki": "Wat_Arun", "label": "Wat Arun, Bangkok", "country": "Thailand", "region": "Asia", "city": "Bangkok"},
    "dubai-abu-dhabi-uae": {"wiki": "Burj_Khalifa", "label": "Burj Khalifa, Dubai", "country": "United Arab Emirates", "region": "Middle East", "city": "Dubai"},
    "london-united-kingdom": {"wiki": "Tower_Bridge", "label": "Tower Bridge, London", "country": "United Kingdom", "region": "Europe", "city": "London"},
    "sydney-australia": {"wiki": "Sydney_Opera_House", "label": "Sydney Opera House, Australia", "country": "Australia", "region": "Oceania", "city": "Sydney"},
    "marrakech-morocco": {"wiki": "Jemaa_el-Fnaa", "label": "Jemaa el-Fnaa & Koutoubia, Marrakech", "country": "Morocco", "region": "Africa", "city": "Marrakech"},
    "rio-de-janeiro-brazil": {"wiki": "Christ_the_Redeemer_(statue)", "label": "Christ the Redeemer, Rio de Janeiro", "country": "Brazil", "region": "South America", "city": "Rio de Janeiro"},
    "banff-toronto-canada": {"wiki": "Lake_Louise_(Alberta)", "label": "Lake Louise, Banff National Park", "country": "Canada", "region": "North America", "city": "Banff"},

    # --- International Countries (remaining from 44-country directory) ---
    "country:japan": {"wiki": "Mount_Fuji", "label": "Mount Fuji, Japan", "country": "Japan", "region": "Asia", "city": "Honshu"},
    "country:thailand": {"wiki": "Grand_Palace", "label": "The Grand Palace, Bangkok", "country": "Thailand", "region": "Asia", "city": "Bangkok"},
    "country:singapore": {"wiki": "Gardens_by_the_Bay", "label": "Gardens by the Bay, Singapore", "country": "Singapore", "region": "Asia", "city": "Singapore"},
    "country:malaysia": {"wiki": "Petronas_Towers", "label": "Petronas Twin Towers, Kuala Lumpur", "country": "Malaysia", "region": "Asia", "city": "Kuala Lumpur"},
    "country:indonesia": {"wiki": "Borobudur", "label": "Borobudur Temple, Indonesia", "country": "Indonesia", "region": "Asia", "city": "Magelang"},
    "country:vietnam": {"wiki": "H%E1%BA%A1_Long_Bay", "label": "Hạ Long Bay, Vietnam", "country": "Vietnam", "region": "Asia", "city": "Quảng Ninh"},
    "country:south-korea": {"wiki": "Gyeongbokgung", "label": "Gyeongbokgung Palace, Seoul", "country": "South Korea", "region": "Asia", "city": "Seoul"},
    "country:nepal": {"wiki": "Swayambhunath", "label": "Swayambhunath Stupa, Kathmandu", "country": "Nepal", "region": "Asia", "city": "Kathmandu"},
    "country:bhutan": {"wiki": "Paro_Taktsang", "label": "Paro Taktsang (Tiger's Nest), Bhutan", "country": "Bhutan", "region": "Asia", "city": "Paro"},
    "country:sri-lanka": {"wiki": "Sigiriya", "label": "Sigiriya Rock Fortress, Sri Lanka", "country": "Sri Lanka", "region": "Asia", "city": "Matale"},
    "country:maldives": {"wiki": "Mal%C3%A9", "label": "Malé & Maldives Coral Atoll", "country": "Maldives", "region": "Asia", "city": "Malé"},
    "country:france": {"wiki": "Paris", "label": "Eiffel Tower, Paris", "country": "France", "region": "Europe", "city": "Paris"},
    "country:italy": {"wiki": "Colosseum", "label": "Colosseum, Rome", "country": "Italy", "region": "Europe", "city": "Rome"},
    "country:switzerland": {"wiki": "Matterhorn", "label": "Matterhorn, Zermatt", "country": "Switzerland", "region": "Europe", "city": "Zermatt"},
    "country:germany": {"wiki": "Brandenburg_Gate", "label": "Brandenburg Gate, Berlin", "country": "Germany", "region": "Europe", "city": "Berlin"},
    "country:spain": {"wiki": "Sagrada_Fam%C3%ADlia", "label": "Basílica de la Sagrada Família, Barcelona", "country": "Spain", "region": "Europe", "city": "Barcelona"},
    "country:united-kingdom": {"wiki": "Tower_Bridge", "label": "Tower Bridge, London", "country": "United Kingdom", "region": "Europe", "city": "London"},
    "country:greece": {"wiki": "Parthenon", "label": "Parthenon, Acropolis of Athens", "country": "Greece", "region": "Europe", "city": "Athens"},
    "country:netherlands": {"wiki": "Canals_of_Amsterdam", "label": "Canals of Amsterdam", "country": "Netherlands", "region": "Europe", "city": "Amsterdam"},
    "country:iceland": {"wiki": "Sk%C3%B3gafoss", "label": "Skógafoss Waterfall, Iceland", "country": "Iceland", "region": "Europe", "city": "Skógar"},
    "country:austria": {"wiki": "Hallstatt", "label": "Hallstatt, Austria", "country": "Austria", "region": "Europe", "city": "Hallstatt"},
    "country:united-arab-emirates": {"wiki": "Sheikh_Zayed_Grand_Mosque", "label": "Sheikh Zayed Grand Mosque, Abu Dhabi", "country": "United Arab Emirates", "region": "Middle East", "city": "Abu Dhabi"},
    "country:saudi-arabia": {"wiki": "Al-Ula", "label": "Al-Ula sandstone formations, Saudi Arabia", "country": "Saudi Arabia", "region": "Middle East", "city": "Al-Ula"},
    "country:oman": {"wiki": "Muscat", "label": "Muscat corniche & forts, Oman", "country": "Oman", "region": "Middle East", "city": "Muscat"},
    "country:qatar": {"wiki": "Doha", "label": "Doha Corniche & skyline, Qatar", "country": "Qatar", "region": "Middle East", "city": "Doha"},
    "country:jordan": {"wiki": "Petra", "label": "Petra, Jordan", "country": "Jordan", "region": "Middle East", "city": "Wadi Musa"},
    "country:turkiye": {"wiki": "Hagia_Sophia", "label": "Hagia Sophia, Istanbul", "country": "Türkiye", "region": "Middle East", "city": "Istanbul"},
    "country:south-africa": {"wiki": "Table_Mountain", "label": "Table Mountain, Cape Town", "country": "South Africa", "region": "Africa", "city": "Cape Town"},
    "country:egypt": {"wiki": "Great_Pyramid_of_Giza", "label": "Great Pyramid of Giza", "country": "Egypt", "region": "Africa", "city": "Giza"},
    "country:morocco": {"wiki": "A%C3%AFt_Benhaddou", "label": "Aït Benhaddou, Morocco", "country": "Morocco", "region": "Africa", "city": "Ouarzazate"},
    "country:kenya": {"wiki": "Maasai_Mara", "label": "Maasai Mara National Reserve, Kenya", "country": "Kenya", "region": "Africa", "city": "Narok"},
    "country:tanzania": {"wiki": "Mount_Kilimanjaro", "label": "Mount Kilimanjaro, Tanzania", "country": "Tanzania", "region": "Africa", "city": "Moshi"},
    "country:mauritius": {"wiki": "Le_Morne_Brabant", "label": "Le Morne Brabant, Mauritius", "country": "Mauritius", "region": "Africa", "city": "Le Morne"},
    "country:seychelles": {"wiki": "La_Digue", "label": "Anse Source d'Argent, La Digue, Seychelles", "country": "Seychelles", "region": "Africa", "city": "La Digue"},
    "country:united-states": {"wiki": "Grand_Canyon", "label": "Grand Canyon, United States", "country": "United States", "region": "North America", "city": "Arizona"},
    "country:canada": {"wiki": "Lake_Louise_(Alberta)", "label": "Lake Louise, Banff National Park", "country": "Canada", "region": "North America", "city": "Banff"},
    "country:mexico": {"wiki": "Chichen_Itza", "label": "El Castillo, Chichén Itzá", "country": "Mexico", "region": "North America", "city": "Yucatán"},
    "country:brazil": {"wiki": "Christ_the_Redeemer_(statue)", "label": "Christ the Redeemer, Rio de Janeiro", "country": "Brazil", "region": "South America", "city": "Rio de Janeiro"},
    "country:argentina": {"wiki": "Perito_Moreno_Glacier", "label": "Perito Moreno Glacier, Patagonia", "country": "Argentina", "region": "South America", "city": "El Calafate"},
    "country:peru": {"wiki": "Machu_Picchu", "label": "Machu Picchu, Peru", "country": "Peru", "region": "South America", "city": "Cusco"},
    "country:chile": {"wiki": "Torres_del_Paine_National_Park", "label": "Torres del Paine, Chile", "country": "Chile", "region": "South America", "city": "Patagonia"},
    "country:australia": {"wiki": "Sydney_Opera_House", "label": "Sydney Opera House, Australia", "country": "Australia", "region": "Oceania", "city": "Sydney"},
    "country:new-zealand": {"wiki": "Milford_Sound", "label": "Milford Sound, Fiordland, New Zealand", "country": "New Zealand", "region": "Oceania", "city": "Fiordland"},
    "country:fiji": {"wiki": "Mamanuca_Islands", "label": "Mamanuca Islands, Fiji", "country": "Fiji", "region": "Oceania", "city": "Nadi"},
}


def fetch_json(url: str) -> dict | None:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def verify_image_url(url: str) -> bool:
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            ctype = resp.headers.get("Content-Type", "")
            return resp.status == 200 and ctype.startswith("image/")
    except Exception:
        return False


def get_commons_metadata(file_title: str) -> dict | None:
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "titles": file_title,
            "prop": "imageinfo",
            "iiprop": "url|size|mime|extmetadata",
            "iiurlwidth": "1200",
            "format": "json",
        }
    )
    data = fetch_json(f"https://commons.wikimedia.org/w/api.php?{params}")
    if not data:
        return None
    pages = data.get("query", {}).get("pages", {})
    for page in pages.values():
        infos = page.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        mime = info.get("mime", "")
        if mime not in ("image/jpeg", "image/png", "image/webp"):
            continue
        meta = info.get("extmetadata", {})
        licence = (meta.get("LicenseShortName", {}).get("value") or "Wikimedia Commons").strip()
        artist_raw = (meta.get("Artist", {}).get("value") or "Wikimedia Commons contributor").strip()
        # Strip simple HTML tags from Artist
        import re
        artist = re.sub(r"<[^>]+>", "", artist_raw).strip()
        artist = " ".join(artist.split())[:180]
        thumb = info.get("thumburl") or info.get("url")
        if not thumb:
            continue
        return {
            "url": thumb,
            "thumbnail_url": thumb,
            "source_page_url": info.get("descriptionurl") or f"https://commons.wikimedia.org/wiki/{urllib.parse.quote(file_title)}",
            "source_website": "Wikimedia Commons",
            "creator_name": artist or "Wikimedia Commons contributor",
            "licence_name": licence,
            "width": info.get("thumbwidth") or info.get("width"),
            "height": info.get("thumbheight") or info.get("height"),
        }
    return None


def search_commons_photo(query_text: str) -> dict | None:
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "list": "search",
            "srnamespace": "6",
            "srsearch": f"{query_text} filetype:bitmap",
            "srlimit": "5",
            "format": "json",
        }
    )
    data = fetch_json(f"https://commons.wikimedia.org/w/api.php?{params}")
    if not data:
        return None
    for item in data.get("query", {}).get("search", []):
        title = item.get("title", "")
        low = title.lower()
        if any(bad in low for bad in (".svg", "logo", "flag", "map", "coat_of_arms", "seal_of")):
            continue
        meta = get_commons_metadata(title)
        if meta and (meta.get("width") or 0) >= 600:
            return meta
    return None


def main() -> None:
    from concurrent.futures import ThreadPoolExecutor, as_completed

    registry: dict[str, dict] = {}
    unique_specs: dict[str, dict[str, str]] = {}
    for spec in TARGETS.values():
        unique_specs.setdefault(spec["wiki"], spec)

    cache_by_wiki: dict[str, dict | None] = {}

    def _resolve_wiki(wiki: str, label: str) -> tuple[str, dict | None]:
        meta = None
        summary = fetch_json(f"https://en.wikipedia.org/api/rest_v1/page/summary/{wiki}")
        if summary:
            orig_src = (summary.get("originalimage") or {}).get("source") or ""
            if orig_src and "/commons/" in orig_src and not orig_src.lower().split("?")[0].endswith(".svg"):
                path_clean = orig_src.split("?")[0]
                parts = path_clean.split("/")
                filename = urllib.parse.unquote(parts[-2] if "/thumb/" in path_clean and len(parts) >= 2 else parts[-1])
                meta = get_commons_metadata(f"File:{filename}")
        if not meta:
            meta = search_commons_photo(label)
        if meta and not verify_image_url(meta["url"]):
            time.sleep(0.4)
            if not verify_image_url(meta["url"]):
                meta = None
        return wiki, meta

    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = [pool.submit(_resolve_wiki, w, s["label"]) for w, s in unique_specs.items()]
        for fut in as_completed(futures):
            w, meta = fut.result()
            cache_by_wiki[w] = meta

    for key, spec in TARGETS.items():
        wiki = spec["wiki"]
        meta = cache_by_wiki.get(wiki)

        if meta:
            registry[key] = {
                **meta,
                "alt_text": spec["label"],
                "attribution": f"Photo by {meta['creator_name']} via Wikimedia Commons ({meta['licence_name']})",
                "country": spec["country"],
                "region": spec["region"],
                "city": spec["city"],
                "verification_status": "verified",
                "last_verified_at": VERIFIED_DATE,
            }
            print(f"[OK] {key} -> {meta['licence_name']}")
        else:
            print(f"[MISS] {key} ({wiki})")

    out_path = Path(__file__).resolve().parent.parent / "app" / "services" / "verified_media_registry.py"
    out_path.write_text(
        '"""\nVerified Wikimedia Commons destination & country image registry.\n'
        f"Auto-verified on {VERIFIED_DATE}.\n"
        '"""\n\n'
        f"VERIFIED_MEDIA_REGISTRY: dict[str, dict] = {json.dumps(registry, indent=2, ensure_ascii=False)}\n",
        encoding="utf-8",
    )
    print(f"\nSaved {len(registry)}/{len(TARGETS)} verified images to {out_path}")


if __name__ == "__main__":
    main()
