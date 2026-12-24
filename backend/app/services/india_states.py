"""
Complete Reference Catalog for India's 28 States, 8 Union Territories,
Tourism Taxonomy Categories, and Curated/Official Tourism Circuits.
"""

import json

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.geography import AttractionCategory, Country, Region, TourismCircuit

# (slug, name, region_type, iso_code, capital, local_name, lat, lon, sample_districts)
INDIA_STATES_AND_UTS: list[tuple[str, str, str, str, str, str, float, float, list[str]]] = [
    # 28 States
    ("andhra-pradesh", "Andhra Pradesh", "state", "IN-AP", "Amaravati", "ఆంధ్రప్రదేశ్", 15.9129, 79.7400, ["Tirupati", "Visakhapatnam", "Alluri Sitharama Raju", "Kurnool"]),
    ("arunachal-pradesh", "Arunachal Pradesh", "state", "IN-AR", "Itanagar", "अरुणाचल प्रदेश", 28.2180, 94.7278, ["Tawang", "Lower Subansiri", "West Kameng"]),
    ("assam", "Assam", "state", "IN-AS", "Dispur", "অসম", 26.2006, 92.9376, ["Kamrup Metropolitan", "Golaghat", "Jorhat"]),
    ("bihar", "Bihar", "state", "IN-BR", "Patna", "बिहार", 25.0961, 85.3131, ["Gaya", "Nalanda", "Patna"]),
    ("chhattisgarh", "Chhattisgarh", "state", "IN-CG", "Raipur", "छत्तीसगढ़", 21.2787, 81.8661, ["Bastar", "Raipur", "Kabirdham"]),
    ("goa", "Goa", "state", "IN-GA", "Panaji", "गोंय", 15.2993, 74.1240, ["North Goa", "South Goa"]),
    ("gujarat", "Gujarat", "state", "IN-GJ", "Gandhinagar", "ગુજરાત", 22.2587, 71.1924, ["Kachchh", "Gir Somnath", "Narmada", "Ahmedabad"]),
    ("haryana", "Haryana", "state", "IN-HR", "Chandigarh", "हरियाणा", 29.0588, 76.0856, ["Kurukshetra", "Gurugram", "Panchkula"]),
    ("himachal-pradesh", "Himachal Pradesh", "state", "IN-HP", "Shimla", "हिमाचल प्रदेश", 31.1048, 77.1734, ["Kullu", "Kangra", "Shimla", "Lahaul and Spiti"]),
    ("jharkhand", "Jharkhand", "state", "IN-JH", "Ranchi", "झारखंड", 23.6102, 85.2799, ["Deoghar", "Ranchi", "Latehar"]),
    ("karnataka", "Karnataka", "state", "IN-KA", "Bengaluru", "ಕರ್ನಾಟಕ", 15.3173, 75.7139, ["Vijayanagara", "Kodagu", "Mysuru", "Uttara Kannada"]),
    ("kerala", "Kerala", "state", "IN-KL", "Thiruvananthapuram", "കേരളം", 10.8505, 76.2711, ["Idukki", "Ernakulam", "Alappuzha", "Wayanad"]),
    ("madhya-pradesh", "Madhya Pradesh", "state", "IN-MP", "Bhopal", "मध्य प्रदेश", 22.9734, 78.6569, ["Chhatarpur", "Ujjain", "Jabalpur", "Mandla"]),
    ("maharashtra", "Maharashtra", "state", "IN-MH", "Mumbai", "महाराष्ट्र", 19.7515, 75.7139, ["Ahilyanagar", "Nashik", "Chhatrapati Sambhajinagar", "Pune", "Mumbai"]),
    ("manipur", "Manipur", "state", "IN-MN", "Imphal", "মণিপুর", 24.6637, 93.9063, ["Bishnupur", "Imphal East", "Ukhrul"]),
    ("meghalaya", "Meghalaya", "state", "IN-ML", "Shillong", "Meghalaya", 25.4670, 91.3662, ["East Khasi Hills", "West Jaintia Hills", "West Garo Hills"]),
    ("mizoram", "Mizoram", "state", "IN-MZ", "Aizawl", "Mizoram", 23.1645, 92.9376, ["Aizawl", "Champhai", "Lunglei"]),
    ("nagaland", "Nagaland", "state", "IN-NL", "Kohima", "Nagaland", 26.1584, 94.5624, ["Kohima", "Mon", "Dimapur"]),
    ("odisha", "Odisha", "state", "IN-OD", "Bhubaneswar", "ଓଡ଼ିଶା", 20.9517, 85.0985, ["Puri", "Khordha", "Koraput"]),
    ("punjab", "Punjab", "state", "IN-PB", "Chandigarh", "ਪੰਜਾਬ", 31.1471, 75.3412, ["Amritsar", "Rupnagar", "Patiala"]),
    ("rajasthan", "Rajasthan", "state", "IN-RJ", "Jaipur", "राजस्थान", 27.0238, 74.2179, ["Jaipur", "Udaipur", "Jaisalmer", "Jodhpur"]),
    ("sikkim", "Sikkim", "state", "IN-SK", "Gangtok", "सिक्किम", 27.5330, 88.5122, ["Gangtok", "Mangan", "Gyalshing"]),
    ("tamil-nadu", "Tamil Nadu", "state", "IN-TN", "Chennai", "தமிழ்நாடு", 11.1271, 78.6569, ["Ramanathapuram", "Madurai", "Kanniyakumari", "Nilgiris"]),
    ("telangana", "Telangana", "state", "IN-TS", "Hyderabad", "తెలంగాణ", 18.1124, 79.0193, ["Hyderabad", "Mulugu", "Nagar Kurnool", "Warangal"]),
    ("tripura", "Tripura", "state", "IN-TR", "Agartala", "ত্রিপুরা", 23.9408, 91.9882, ["Sepahijala", "Gomati", "Unakoti"]),
    ("uttar-pradesh", "Uttar Pradesh", "state", "IN-UP", "Lucknow", "उत्तर प्रदेश", 26.8467, 80.9462, ["Varanasi", "Agra", "Ayodhya", "Prayagraj"]),
    ("uttarakhand", "Uttarakhand", "state", "IN-UK", "Dehradun", "उत्तराखण्ड", 30.0668, 79.0193, ["Chamoli", "Rudraprayag", "Nainital", "Haridwar"]),
    ("west-bengal", "West Bengal", "state", "IN-WB", "Kolkata", "পশ্চিমবঙ্গ", 22.9868, 87.8550, ["Darjeeling", "South 24 Parganas", "Kolkata"]),
    # 8 Union Territories
    ("andaman-and-nicobar-islands", "Andaman and Nicobar Islands", "union_territory", "IN-AN", "Sri Vijaya Puram", "अंडमान और निकोबार", 11.7401, 92.6586, ["South Andaman", "North and Middle Andaman"]),
    ("chandigarh", "Chandigarh", "union_territory", "IN-CH", "Chandigarh", "चंडीगढ़", 30.7333, 76.7794, ["Chandigarh"]),
    ("dadra-and-nagar-haveli-and-daman-and-diu", "Dadra and Nagar Haveli and Daman and Diu", "union_territory", "IN-DH", "Daman", "दमन और दीव", 20.3974, 72.8328, ["Daman", "Diu", "Dadra and Nagar Haveli"]),
    ("delhi", "Delhi", "union_territory", "IN-DL", "New Delhi", "दिल्ली", 28.7041, 77.1025, ["New Delhi", "Central Delhi", "South Delhi"]),
    ("jammu-and-kashmir", "Jammu and Kashmir", "union_territory", "IN-JK", "Srinagar / Jammu", "جموں و کشمیر", 33.7782, 76.5762, ["Srinagar", "Anantnag", "Reasi"]),
    ("ladakh", "Ladakh", "union_territory", "IN-LA", "Leh", "ལ་དྭགས", 34.1526, 77.5771, ["Leh", "Kargil"]),
    ("lakshadweep", "Lakshadweep", "union_territory", "IN-LD", "Kavaratti", "ലക്ഷദ്വീപ്", 10.5667, 72.6417, ["Lakshadweep"]),
    ("puducherry", "Puducherry", "union_territory", "IN-PY", "Puducherry", "புதுச்சேரி", 11.9416, 79.8083, ["Puducherry", "Karaikal"]),
]

EXTENDED_TOURISM_CATEGORIES: list[tuple[str, str, str, str]] = [
    ("spiritual", "Religious & Spiritual", "Temples, Jyotirlingas, pilgrimage shrines, monasteries, churches, mosques, and ashrams.", "Landmark"),
    ("heritage", "Historical & Heritage", "Forts, palaces, archaeological parks, UNESCO monuments, caves, and heritage villages.", "Castle"),
    ("nature", "Nature & Landscape", "Waterfalls, beaches, lakes, hill stations, wildlife sanctuaries, and national parks.", "Trees"),
    ("adventure", "Adventure Tourism", "Trekking trails, rafting, scuba diving, safaris, paragliding, and mountain passes.", "Mountain"),
    ("family", "Family & Recreational", "Science centers, zoos, aquariums, planetariums, theme parks, and public gardens.", "FerrisWheel"),
    ("culture", "Cultural & Local", "Handicraft villages, art districts, traditional performance venues, and living festivals.", "Palette"),
    ("food-shopping", "Food & Shopping", "Historic food streets, handloom markets, spice bazaars, and regional culinary hubs.", "Utensils"),
    ("educational", "Educational & Special Interest", "Space museums, railway heritage, architecture landmarks, and public observatories.", "GraduationCap"),
    ("hidden-gems", "Hidden Gems & Unexplored", "Verified lesser-known waterfalls, quiet beaches, village lakes, and regional viewpoints.", "Sparkles"),
]

INDIA_CIRCUITS_DATA: list[dict] = [
    {
        "slug": "jyotirlinga-south-north-circuit",
        "name": "Sacred Jyotirlinga Pilgrimage Route",
        "circuit_type": "spiritual",
        "is_official_designation": False,
        "summary": "Tripora curated pilgrimage corridor linking Rameswaram, Srisailam, Varanasi, and Ujjain Jyotirlingas with rail and road connectivity.",
        "best_season": "October – March",
        "recommended_days": 10,
        "stops": ["Rameswaram (Ramanathaswamy)", "Srisailam (Mallikarjuna)", "Ujjain (Mahakaleshwar)", "Varanasi (Kashi Vishwanath)"],
        "states": ["tamil-nadu", "andhra-pradesh", "madhya-pradesh", "uttar-pradesh"],
    },
    {
        "slug": "buddhist-heritage-circuit",
        "name": "Buddhist Heritage Circuit (Official Swadesh Darshan Theme)",
        "circuit_type": "spiritual",
        "is_official_designation": True,
        "summary": "Follows major Buddhist sites across Bihar and Uttar Pradesh including Bodh Gaya, Nalanda, and Sarnath near Varanasi.",
        "best_season": "October – March",
        "recommended_days": 6,
        "stops": ["Bodh Gaya", "Rajgir & Nalanda", "Sarnath (Varanasi)", "Kushinagar"],
        "states": ["bihar", "uttar-pradesh"],
    },
    {
        "slug": "south-india-temple-and-boulder-route",
        "name": "Deccan & Tamil Heritage Circuit",
        "circuit_type": "heritage",
        "is_official_designation": False,
        "summary": "Tripora curated heritage route combining Hyderabad's Qutb Shahi citadels, Hampi's Vijayanagara stone temples, and coastal Rameswaram.",
        "best_season": "October – February",
        "recommended_days": 7,
        "stops": ["Hyderabad (Charminar & Golconda)", "Hampi (Virupaksha & Vittala)", "Rameswaram (Pamban & Temple)"],
        "states": ["telangana", "karnataka", "tamil-nadu"],
    },
    {
        "slug": "western-ghats-coffee-and-tea-circuit",
        "name": "Western Ghats Mist & Spice Route",
        "circuit_type": "nature",
        "is_official_designation": False,
        "summary": "Tripora curated highland nature route from Coorg coffee estates in Karnataka to Munnar tea valleys in Kerala.",
        "best_season": "September – March",
        "recommended_days": 6,
        "stops": ["Coorg (Madikeri & Abbey Falls)", "Wayanad", "Munnar & Kochi"],
        "states": ["karnataka", "kerala"],
    },
    {
        "slug": "shirdi-shani-trimbakeshwar-circuit",
        "name": "Shirdi, Shani Shingnapur & Trimbakeshwar Spiritual Trail",
        "circuit_type": "spiritual",
        "is_official_designation": False,
        "summary": "Tripora curated Maharashtra pilgrimage trail linking Sai Baba Samadhi Mandir in Shirdi (Ahilyanagar) with Shani Shingnapur and Trimbakeshwar Jyotirlinga (Nashik).",
        "best_season": "October – March",
        "recommended_days": 3,
        "stops": ["Shirdi (Samadhi Mandir & Dwarkamai)", "Shani Shingnapur", "Nashik & Trimbakeshwar Jyotirlinga"],
        "states": ["maharashtra"],
    },
]


async def ensure_india_hierarchy_seeded(db: AsyncSession) -> None:
    india = (await db.execute(select(Country).where(Country.iso_code == "IND"))).scalar_one_or_none()
    if not india:
        return

    for slug, name, rtype, iso_code, capital, local_name, lat, lon, districts in INDIA_STATES_AND_UTS:
        state_reg = (
            await db.execute(
                select(Region).where(Region.country_id == india.id, Region.slug == slug)
            )
        ).scalar_one_or_none()
        if not state_reg:
            state_reg = Region(
                country_id=india.id,
                name=name,
                slug=slug,
                region_type=rtype,
                iso_code=iso_code,
                local_name=local_name,
                capital=capital,
                latitude=lat,
                longitude=lon,
            )
            db.add(state_reg)
            await db.flush()
        else:
            state_reg.region_type = rtype
            if not state_reg.iso_code:
                state_reg.iso_code = iso_code
                state_reg.local_name = local_name
                state_reg.capital = capital
                state_reg.latitude = lat
                state_reg.longitude = lon

        for d_name in districts:
            d_slug = f"{slug}-{d_name.lower().replace(' ', '-').replace('&', 'and')}"
            existing_dist = (
                await db.execute(
                    select(Region).where(Region.country_id == india.id, Region.slug == d_slug)
                )
            ).scalar_one_or_none()
            if not existing_dist:
                db.add(
                    Region(
                        country_id=india.id,
                        parent_region_id=state_reg.id,
                        name=d_name,
                        slug=d_slug,
                        region_type="district",
                    )
                )

    for c_slug, c_name, c_desc, c_icon in EXTENDED_TOURISM_CATEGORIES:
        existing_cat = (
            await db.execute(select(AttractionCategory).where(AttractionCategory.slug == c_slug))
        ).scalar_one_or_none()
        if not existing_cat:
            db.add(
                AttractionCategory(
                    slug=c_slug,
                    name=c_name,
                    description=c_desc,
                    icon_name=c_icon,
                )
            )

    for circuit in INDIA_CIRCUITS_DATA:
        existing_circ = (
            await db.execute(select(TourismCircuit).where(TourismCircuit.slug == circuit["slug"]))
        ).scalar_one_or_none()
        if not existing_circ:
            db.add(
                TourismCircuit(
                    slug=circuit["slug"],
                    name=circuit["name"],
                    circuit_type=circuit["circuit_type"],
                    is_official_designation=circuit["is_official_designation"],
                    summary=circuit["summary"],
                    best_season=circuit["best_season"],
                    recommended_days=circuit["recommended_days"],
                    stops_json=json.dumps(circuit["stops"]),
                    states_json=json.dumps(circuit["states"]),
                )
            )

    await db.commit()
