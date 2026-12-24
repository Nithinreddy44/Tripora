"""
Curated global reference destination catalog (`is_seed_data=True`) spanning 6 continents,
complete with structured Flight, Train, and Bus transit details and verified attraction coordinates.
"""

from app.services.india_expansion_catalog import (
    INDIA_EXPANSION_DESTINATIONS,
    INDIA_EXPANSION_IMAGE_BY_SLUG,
)
from app.services.international_catalog import (
    COUNTRY_BY_ISO3,
    INTERNATIONAL_COUNTRIES,
    INTERNATIONAL_EXTRA_DESTINATIONS,
)
from app.services.shirdi_catalog import (
    SHIRDI_AND_NEARBY_DESTINATIONS,
    SHIRDI_IMAGE_BY_SLUG,
)

_BASE_GLOBAL_COUNTRIES = [
    ("IND", "India", "Asia", "INR", "en", "Asia/Kolkata"),
    ("JPN", "Japan", "Asia", "JPY", "ja", "Asia/Tokyo"),
    ("IDN", "Indonesia", "Asia", "IDR", "id", "Asia/Makassar"),
    ("SGP", "Singapore", "Asia", "SGD", "en", "Asia/Singapore"),
    ("ITA", "Italy", "Europe", "EUR", "it", "Europe/Rome"),
    ("FRA", "France", "Europe", "EUR", "fr", "Europe/Paris"),
    ("CHE", "Switzerland", "Europe", "CHF", "de", "Europe/Zurich"),
    ("EGY", "Egypt", "Africa", "EGP", "ar", "Africa/Cairo"),
    ("ZAF", "South Africa", "Africa", "ZAR", "en", "Africa/Johannesburg"),
    ("JOR", "Jordan", "Asia", "JOD", "ar", "Asia/Amman"),
    ("USA", "United States", "North America", "USD", "en", "America/New_York"),
    ("PER", "Peru", "South America", "PEN", "es", "America/Lima"),
    ("NZL", "New Zealand", "Oceania", "NZD", "en", "Pacific/Auckland"),
]

_seen_country_iso = {row[0] for row in _BASE_GLOBAL_COUNTRIES}
GLOBAL_COUNTRIES = list(_BASE_GLOBAL_COUNTRIES)
for _c in INTERNATIONAL_COUNTRIES:
    if _c["iso_code"] not in _seen_country_iso:
        _seen_country_iso.add(_c["iso_code"])
        GLOBAL_COUNTRIES.append(
            (
                _c["iso_code"],
                _c["name"],
                _c["region"],
                _c["currency"],
                _c["languages"][0] if _c["languages"] else "en",
                _c["timezone_hint"],
            )
        )

# Maps destination slug -> image path in /images/destinations/
IMAGE_BY_SLUG = {
    "rameswaram-india": "/images/destinations/rameswaram.png",
    "jaipur-india": "/images/destinations/jaipur.png",
    "varanasi-india": "/images/destinations/varanasi.jpg",
    "munnar-kerala-india": "/images/destinations/munnar.jpg",
    "goa-india": "/images/destinations/goa.jpg",
    "hyderabad-india": "/images/destinations/hyderabad.jpg",
    "hampi-india": "/images/destinations/hampi.jpg",
    "coorg-india": "/images/destinations/coorg.jpg",
    "kyoto-japan": "/images/destinations/kyoto.png",
    "bali-indonesia": "/images/destinations/bali.jpg",
    "singapore-city": "/images/destinations/singapore.jpg",
    "amalfi-coast-italy": "/images/destinations/amalfi.png",
    "paris-france": "/images/destinations/paris.jpg",
    "swiss-alps-interlaken": "/images/destinations/interlaken.jpg",
    "cairo-giza-egypt": "/images/destinations/cairo.jpg",
    "cape-town-south-africa": "/images/destinations/capetown.jpg",
    "petra-jordan": "/images/destinations/petra.jpg",
    "new-york-city-usa": "/images/destinations/nyc.jpg",
    "cusco-machu-picchu-peru": "/images/destinations/machupicchu.jpg",
    "queenstown-new-zealand": "/images/destinations/queenstown.jpg",
    "rishikesh-india": "/images/destinations/rishikesh.jpg",
    "manali-india": "/images/destinations/manali.jpg",
    "andaman-havelock-india": "/images/destinations/andaman.jpg",
    "tirupati-india": "/images/destinations/tirupati.jpg",
    "araku-vizag-india": "/images/destinations/araku.jpg",
    **{
        d["slug"]: COUNTRY_BY_ISO3.get(d["country_iso"], {}).get(
            "hero_image_url", "/images/destinations/kyoto.png"
        )
        for d in INTERNATIONAL_EXTRA_DESTINATIONS
    },
    **INDIA_EXPANSION_IMAGE_BY_SLUG,
    **SHIRDI_IMAGE_BY_SLUG,
}

TRANSIT_UPDATES_EXISTING = {
    "rameswaram-india": {
        "flights": [
            {
                "mode": "Flight",
                "hub_name": "Madurai Airport",
                "hub_code": "IXM",
                "summary": "Nearest domestic airport with direct flights from Chennai, Bengaluru, Hyderabad, and Mumbai.",
                "estimated_transfer": "~175 km · 3.5h by road or rail",
            },
            {
                "mode": "Flight",
                "hub_name": "Tiruchirappalli International Airport",
                "hub_code": "TRZ",
                "summary": "Secondary international gateway with regional Gulf & Southeast Asia links.",
                "estimated_transfer": "~235 km · 4.5h by highway",
            },
        ],
        "trains": [
            {
                "mode": "Train",
                "hub_name": "Rameswaram Railway Station",
                "hub_code": "RMM",
                "summary": "Direct Indian Railways services from Chennai Egmore, Madurai, Coimbatore, Kanyakumari, and Varanasi via the iconic Pamban sea rail bridge.",
                "estimated_transfer": "2 km from Ramanathaswamy Temple",
            },
        ],
        "buses": [
            {
                "mode": "Bus",
                "hub_name": "Rameswaram Bus Stand (TNSTC / SETC)",
                "hub_code": "TNSTC",
                "summary": "Frequent state express and deluxe coaches from Madurai, Chennai, Trichy, and Tirunelveli; local island buses run to Pamban and Dhanushkodi checkpost.",
                "estimated_transfer": "1.5 km from town center; autos available 24/7",
            },
        ],
        "local_notes": "Confirm Pamban rail bridge operational status and seasonal Dhanushkodi daytime road gate hours before travel.",
    },
    "jaipur-india": {
        "flights": [
            {
                "mode": "Flight",
                "hub_name": "Jaipur International Airport",
                "hub_code": "JAI",
                "summary": "Direct domestic connections across India plus select Middle East & Southeast Asia routes.",
                "estimated_transfer": "13 km · 30 min to Pink City",
            },
        ],
        "trains": [
            {
                "mode": "Train",
                "hub_name": "Jaipur Junction",
                "hub_code": "JP",
                "summary": "Shatabdi, Vande Bharat, and overnight expresses linking New Delhi (4.5h), Agra, Udaipur, and Mumbai.",
                "estimated_transfer": "Central city location · Metro & cab links",
            },
        ],
        "buses": [
            {
                "mode": "Bus",
                "hub_name": "Sindhi Camp Interstate Bus Terminal",
                "hub_code": "RSRTC",
                "summary": "RSRTC Volvo Gold Line coaches every 30–60 min along the Delhi–Jaipur–Udaipur highway corridor.",
                "estimated_transfer": "Connected to Jaipur Metro Pink Line",
            },
        ],
        "local_notes": "Use Jaipur Metro, app-based cabs, or negotiated e-rickshaws inside the walled Old City.",
    },
    "kyoto-japan": {
        "flights": [
            {
                "mode": "Flight",
                "hub_name": "Kansai International Airport",
                "hub_code": "KIX",
                "summary": "Primary international gateway for Kansai; take the JR Haruka Limited Express directly to Kyoto Station.",
                "estimated_transfer": "75 min via JR Haruka Express",
            },
        ],
        "trains": [
            {
                "mode": "Train",
                "hub_name": "Kyoto Station (Shinkansen & JR)",
                "hub_code": "KYO",
                "summary": "Tokaido Shinkansen bullet trains reach Tokyo in ~2h 15m and Shin-Osaka in 15m; JR Nara & Sagano lines connect Fushimi Inari and Arashiyama.",
                "estimated_transfer": "Central rail & subway interchange",
            },
        ],
        "buses": [
            {
                "mode": "Bus",
                "hub_name": "Kyoto City Bus & Keihan Express",
                "hub_code": "ICOCA/SUICA",
                "summary": "Extensive municipal bus network reaching Gion, Kinkaku-ji, and Kiyomizu-dera; highway coaches connect Kansai & Tokyo overnight.",
                "estimated_transfer": "Subway + bus day passes accepted with IC cards",
            },
        ],
        "local_notes": "Prefer rail/subway during peak cherry blossom & autumn seasons when temple district roads congest.",
    },
    "amalfi-coast-italy": {
        "flights": [
            {
                "mode": "Flight",
                "hub_name": "Naples International Airport",
                "hub_code": "NAP",
                "summary": "Closest major airport with Alibus shuttle to Napoli Centrale rail station or private coastal transfers.",
                "estimated_transfer": "65 km · 1.5–2h to Amalfi",
            },
        ],
        "trains": [
            {
                "mode": "Train",
                "hub_name": "Salerno & Sorrento Rail Gateways",
                "hub_code": "TRENITALIA",
                "summary": "Frecciarossa & Italo high-speed trains stop at Salerno (east gateway); Circumvesuviana commuter trains reach Sorrento (west gateway).",
                "estimated_transfer": "Ferry or SITA bus onward from Salerno/Sorrento",
            },
        ],
        "buses": [
            {
                "mode": "Bus",
                "hub_name": "SITA Sud Coastal Buses",
                "hub_code": "SITA",
                "summary": "Scenic cliffside coaches linking Sorrento, Positano, Praiano, Amalfi, Ravello, and Salerno (tickets must be bought before boarding at tabacchi).",
                "estimated_transfer": "Seasonal high-speed ferries bypass summer road traffic",
            },
        ],
        "local_notes": "Pack light luggage—many cliffside towns involve steep stone staircases from bus stops and harbors.",
    },
}

def build_india_destination_entry(
    *,
    slug: str,
    name: str,
    region_name: str,
    tagline: str,
    summary: str,
    latitude: float,
    longitude: float,
    days_min: int,
    days_max: int,
    best_season: str,
    budget_usd: float,
    styles: list[str],
    transit: dict,
    attractions: list[tuple[str, str, str, str, float, float, int]],
) -> dict:
    """Reusable template for adding verified Indian destinations with transit, season, budget, and attractions."""
    return {
        "slug": slug,
        "name": name,
        "country_iso": "IND",
        "region_name": region_name,
        "tagline": tagline,
        "summary": summary,
        "latitude": latitude,
        "longitude": longitude,
        "days_min": days_min,
        "days_max": days_max,
        "best_season": best_season,
        "budget_usd": budget_usd,
        "styles": styles,
        "transit": transit,
        "attractions": attractions,
    }


NEW_GLOBAL_DESTINATIONS = [
    {
        "slug": "varanasi-india",
        "name": "Varanasi",
        "country_iso": "IND",
        "region_name": "Uttar Pradesh",
        "tagline": "Dawn chants, river ghats, and millennia of living spiritual heritage.",
        "summary": "Set along a crescent bend of the River Ganga, Varanasi is one of the world's oldest continuously inhabited cities, celebrated for sunrise boat rides, evening Ganga Aarti, and ancient silk weaving.",
        "latitude": 25.3176,
        "longitude": 82.9739,
        "days_min": 2,
        "days_max": 3,
        "best_season": "October – March",
        "budget_usd": 45.0,
        "styles": ["spiritual", "heritage", "culture"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "Lal Bahadur Shastri International Airport", "hub_code": "VNS", "summary": "Direct flights from Delhi, Mumbai, Bengaluru, Kolkata, and Kathmandu.", "estimated_transfer": "26 km · 45–60 min to ghats"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Varanasi Junction & Banaras", "hub_code": "BSB", "summary": "Vande Bharat and Rajdhani trains connect New Delhi (~8h), Prayagraj, and Kolkata.", "estimated_transfer": "4 km to Dashashwamedh Ghat"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Chaudhary Charan Singh Bus Stand", "hub_code": "UPSRTC", "summary": "State and AC Volvo buses linking Lucknow, Prayagraj, Gorakhpur, and Bodh Gaya.", "estimated_transfer": "Cycle/auto-rickshaws reach pedestrian ghat lanes"},
            ],
            "local_notes": "Old city lanes near the ghats are pedestrian-friendly; hire licensed wooden rowboats at dawn.",
        },
        "attractions": [
            ("dashashwamedh-ghat", "Dashashwamedh Ghat", "spiritual", "Principal riverfront ghat hosting the nightly ceremonial Ganga Aarti with brass lamps and chants.", 25.3069, 83.0104, 90),
            ("kashi-vishwanath-corridor", "Kashi Vishwanath Temple Corridor", "spiritual", "Historic Jyotirlinga complex linked directly to the riverfront via sculpted sandstone walkways.", 25.3109, 83.0107, 120),
            ("sarnath-dhamek-stupa", "Sarnath & Dhamek Stupa", "heritage", "Peaceful archaeological park 10 km northeast where Gautama Buddha delivered his first sermon.", 25.3811, 83.0214, 120),
        ],
    },
    {
        "slug": "munnar-kerala-india",
        "name": "Munnar & Kochi",
        "country_iso": "IND",
        "region_name": "Kerala",
        "tagline": "Misty Western Ghats tea valleys paired with historic spice-port alleys.",
        "summary": "From emerald high-altitude tea estates and Nilgiri tahr habitats in Munnar to Chinese fishing nets and spice warehouses in Fort Kochi, Kerala blends cloud-forest serenity with maritime history.",
        "latitude": 10.0889,
        "longitude": 77.0595,
        "days_min": 3,
        "days_max": 5,
        "best_season": "September – March",
        "budget_usd": 58.0,
        "styles": ["nature", "culture", "beaches"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "Cochin International Airport", "hub_code": "COK", "summary": "Major international and domestic hub linking Mumbai, Delhi, Bengaluru, Singapore, and Gulf cities.", "estimated_transfer": "110 km · 3.5h scenic hill drive to Munnar"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Aluva & Ernakulam Junction", "hub_code": "ERS", "summary": "Coastal rail trunk connecting Thiruvananthapuram, Kozhikode, Chennai, and Bengaluru.", "estimated_transfer": "Road cab/bus uphill from Aluva to Munnar"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "KSRTC Munnar & Ernakulam Depots", "hub_code": "KSRTC", "summary": "Frequent hill buses from Ernakulam, Aluva, Thekkady, and Coimbatore.", "estimated_transfer": "Kochi Water Metro serves Fort Kochi & Vypeen"},
            ],
            "local_notes": "Carry a light jacket for Munnar mornings (12°C–18°C) and allow extra time on winding mountain ghat roads.",
        },
        "attractions": [
            ("eravikulam-national-park", "Eravikulam National Park", "nature", "High-elevation shola grasslands protecting the endangered Nilgiri tahr beneath Anamudi Peak.", 10.1973, 77.0622, 150),
            ("mattupetty-dam-tea-estates", "Mattupetty & Tea Museum", "nature", "Mirror-still mountain reservoir ringed by rolling silver-oak and tea plantations.", 10.1066, 77.1243, 90),
            ("fort-kochi-fishing-nets", "Fort Kochi Waterfront", "heritage", "16th-century coastal quarter famed for cantilevered Chinese fishing nets, cafes, and spice lanes.", 9.9658, 76.2421, 120),
        ],
    },
    {
        "slug": "goa-india",
        "name": "Goa",
        "country_iso": "IND",
        "region_name": "Goa",
        "tagline": "Palm-fringed Arabian Sea coves, whitewashed heritage churches, and Konkan spice.",
        "summary": "India's coastal enclave pairs golden southern crescents like Palolem and Agonda with Old Goa's UNESCO baroque cathedrals, Aguada headland forts, and vibrant Konkani cuisine.",
        "latitude": 15.2993,
        "longitude": 74.1240,
        "days_min": 3,
        "days_max": 5,
        "best_season": "November – February",
        "budget_usd": 65.0,
        "styles": ["beaches", "heritage", "culture"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "Manohar (Mopa) & Dabolim Airports", "hub_code": "GOX / GOI", "summary": "Served by frequent domestic flights across India plus seasonal international charters.", "estimated_transfer": "40–60 min to Panaji or coastal beaches"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Madgaon & Thivim (Konkan Railway)", "hub_code": "MAO / THVM", "summary": "Scenic Konkan Railway coastal line from Mumbai, Pune, Mangaluru, and Bengaluru.", "estimated_transfer": "Thivim serves North Goa; Madgaon serves South Goa"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Kadamba Transport (KTC) Terminals", "hub_code": "KTC", "summary": "Electric shuttles from GOX/GOI airports to Panaji, Mapusa, and Margao, plus overnight sleepers from Bengaluru/Mumbai.", "estimated_transfer": "Local ferries & scooter/cab rentals connect coastal beaches"},
            ],
            "local_notes": "North and South Goa beaches are 60–90 minutes apart; base yourself near your preferred shoreline.",
        },
        "attractions": [
            ("basilica-of-bom-jesus", "Basilica of Bom Jesus (Old Goa)", "heritage", "UNESCO-listed 1605 laterite and baroque church preserving centuries of Indo-Portuguese architecture.", 15.5009, 73.9116, 75),
            ("fort-aguada", "Fort Aguada Headland", "heritage", "17th-century coastal bastion and lighthouse overlooking the Mandovi estuary and Arabian Sea.", 15.4920, 73.7737, 60),
            ("palolem-beach", "Palolem Crescent Bay", "beaches", "Calm, sheltered southern bay framed by coconut palms and gentle kayaking waters.", 15.0100, 74.0232, 150),
        ],
    },
    {
        "slug": "bali-indonesia",
        "name": "Bali",
        "country_iso": "IDN",
        "region_name": "Bali",
        "tagline": "Volcanic rice terraces, cliffside sea temples, and coral reef horizons.",
        "summary": "Indonesia's Island of the Gods balances Ubud's jungle canopy and terraced rice paddies with dramatic limestone sea cliffs at Uluwatu and clear diving waters around Nusa Penida.",
        "latitude": -8.4095,
        "longitude": 115.1889,
        "days_min": 4,
        "days_max": 7,
        "best_season": "May – September",
        "budget_usd": 78.0,
        "styles": ["beaches", "spiritual", "nature"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "I Gusti Ngurah Rai International Airport", "hub_code": "DPS", "summary": "Direct international flights from Singapore, Kuala Lumpur, Australia, Japan, and Middle East hubs.", "estimated_transfer": "30 min to Seminyak/Uluwatu; 75 min to Ubud"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "No Passenger Rail on Bali", "hub_code": "N/A", "summary": "Bali has no rail network; travelers connecting from Java take KAI trains to Banyuwangi Ketapang followed by a 45-min Gilimanuk ferry.", "estimated_transfer": "Fast boats link Sanur to Nusa Penida in 40 min"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Trans Metro Dewata & Shuttle Coaches", "hub_code": "PERAMA", "summary": "Public Trans Metro buses cover Denpasar–Ubud–Nusa Dua corridors alongside private tourist shuttles.", "estimated_transfer": "Licensed drivers or rideshare scooters fill last-mile gaps"},
            ],
            "local_notes": "Allow extra buffer between Ubud and southern beaches due to single-lane village traffic.",
        },
        "attractions": [
            ("tegallalang-rice-terraces", "Tegallalang Rice Terraces", "nature", "UNESCO-recognized subak irrigation terraces carved along misty Ubud river valleys.", -8.4312, 115.2793, 90),
            ("uluwatu-temple", "Pura Luhur Uluwatu", "spiritual", "Dramatic sea temple perched 70 meters above crashing Indian Ocean swells.", -8.8291, 115.0849, 120),
        ],
    },
    {
        "slug": "singapore-city",
        "name": "Singapore",
        "country_iso": "SGP",
        "region_name": "Central Region",
        "tagline": "Biophilic skygardens, hawker heritage, and seamless island transit.",
        "summary": "A lush tropical city-state uniting futuristic supertrees and waterfront architecture with historic Peranakan shophouses in Joo Chiat, Little India, and Chinatown.",
        "latitude": 1.3521,
        "longitude": 103.8198,
        "days_min": 3,
        "days_max": 4,
        "best_season": "February – April & July – September",
        "budget_usd": 165.0,
        "styles": ["culture", "nature", "architecture"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "Singapore Changi Airport", "hub_code": "SIN", "summary": "Global aviation hub with direct flights worldwide and an indoor Rain Vortex garden at Jewel.", "estimated_transfer": "25–35 min via MRT East-West Line"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "MRT Subway & Woodlands CIQ", "hub_code": "MRT", "summary": "Dense, air-conditioned MRT lines reach virtually every attraction; KTM Shuttle Tebrau connects across the Causeway to Johor Bahru.", "estimated_transfer": "Tap contactless credit card or EZ-Link at gates"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "SBS Transit & SMRT Buses", "hub_code": "BUS", "summary": "Double-decker public buses plus cross-border coaches from Malaysia via Golden Mile/Bugis.", "estimated_transfer": "Integrated distance-based fares with MRT"},
            ],
            "local_notes": "Contactless Visa/Mastercard works directly on all MRT trains and public buses.",
        },
        "attractions": [
            ("gardens-by-the-bay", "Gardens by the Bay", "nature", "Waterfront botanical park featuring cooled Cloud Forest domes and illuminated Supertree canopies.", 1.2816, 103.8636, 150),
            ("kampong-glam-sultan-mosque", "Kampong Glam & Arab Street", "culture", "Vibrant heritage quarter of textile boutiques, street murals, and the golden-domed Sultan Mosque.", 1.3023, 103.8590, 90),
        ],
    },
    {
        "slug": "paris-france",
        "name": "Paris",
        "country_iso": "FRA",
        "region_name": "Île-de-France",
        "tagline": "Haussmann boulevards, river museums, and neighborhood patisseries.",
        "summary": "France's luminous capital connects world-class art museums along the Seine with walkable Left Bank bookshops, Montmartre hilltop lanes, and high-speed rail across Europe.",
        "latitude": 48.8566,
        "longitude": 2.3522,
        "days_min": 3,
        "days_max": 5,
        "best_season": "April – June & September – October",
        "budget_usd": 210.0,
        "styles": ["culture", "heritage", "architecture"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "Charles de Gaulle & Orly Airports", "hub_code": "CDG / ORY", "summary": "Major international hubs linked to central Paris by RER B (CDG) and Metro Line 14 (Orly).", "estimated_transfer": "30–45 min by express rail"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Gare du Nord, Gare de Lyon & Montparnasse", "hub_code": "SNCF / EUROSTAR", "summary": "Eurostar from London (2h 15m), Thalys from Amsterdam/Brussels, and TGV high-speed trains across France.", "estimated_transfer": "Integrated with Paris Metro lines 1–14"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "RATP City Buses & FlixBus Bercy", "hub_code": "RATP", "summary": "Scenic surface buses across central districts plus international coaches arriving at Paris Bercy-Seine.", "estimated_transfer": "Use Navigo Easy passes across Metro & buses"},
            ],
            "local_notes": "Book timed-entry slots weeks ahead for the Louvre and Eiffel Tower.",
        },
        "attractions": [
            ("louvre-museum", "Louvre Museum", "heritage", "Former royal palace along the Seine housing classical antiquities, sculptures, and Renaissance masterworks.", 48.8606, 2.3376, 180),
            ("eiffel-tower-champ-de-mars", "Eiffel Tower & Champ de Mars", "heritage", "Wrought-iron 1889 architectural icon overlooking the Seine and Trocadéro gardens.", 48.8584, 2.2945, 120),
            ("montmartre-sacre-coeur", "Montmartre & Sacré-Cœur", "culture", "Cobblestone hilltop artists' quarter crowned by white travertine domes above the skyline.", 48.8867, 2.3431, 105),
        ],
    },
    {
        "slug": "swiss-alps-interlaken",
        "name": "Interlaken & Jungfrau",
        "country_iso": "CHE",
        "region_name": "Bernese Oberland",
        "tagline": "Glacier-fed lakes, cogwheel mountain railways, and sheer alpine cliffs.",
        "summary": "Nestled between turquoise Lakes Thun and Brienz, Interlaken is the rail gateway to Lauterbrunnen's 72 waterfalls, car-free Wengen, and high-alpine Jungfraujoch.",
        "latitude": 46.6863,
        "longitude": 7.8632,
        "days_min": 3,
        "days_max": 5,
        "best_season": "June – September & December – March",
        "budget_usd": 240.0,
        "styles": ["nature", "adventure"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "Zurich & Geneva Airports", "hub_code": "ZRH / GVA", "summary": "Direct airport rail stations connect straight into Switzerland's SBB intercity network.", "estimated_transfer": "2h by panoramic SBB train from Zurich"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Interlaken Ost & West (SBB / BOB)", "hub_code": "SBB", "summary": "Clockwork Swiss InterCity, Luzern–Interlaken Express, and mountain cogwheel trains to Lauterbrunnen, Grindelwald, and Jungfraujoch.", "estimated_transfer": "Swiss Travel Pass covers trunk rail & boats"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "PostAuto (PostBus Switzerland)", "hub_code": "POSTBUS", "summary": "Yellow alpine coaches reaching high mountain passes, valleys, and trailheads.", "estimated_transfer": "Timed connections at Interlaken & Lauterbrunnen stations"},
            ],
            "local_notes": "Check live mountain webcams before purchasing high-altitude Jungfraujoch rail tickets.",
        },
        "attractions": [
            ("lauterbrunnen-valley", "Lauterbrunnen Waterfall Valley", "nature", "U-shaped glacial valley framed by towering limestone cliffs and Staubbach Falls.", 46.5935, 7.9091, 150),
            ("jungfraujoch-top-of-europe", "Jungfraujoch Railway & Aletsch Glacier", "adventure", "Europe's highest railway station at 3,454 m overlooking the vast Aletsch icefield.", 46.5475, 7.9851, 210),
        ],
    },
    {
        "slug": "cairo-giza-egypt",
        "name": "Cairo & Giza",
        "country_iso": "EGY",
        "region_name": "Cairo & Giza",
        "tagline": "Monumental Old Kingdom pyramids beside bustling Nile souks.",
        "summary": "Africa's largest metropolis bridges 4,500-year-old limestone wonders on the Giza Plateau with medieval Islamic courtyards, Nile felucca sails, and the Grand Egyptian Museum.",
        "latitude": 30.0444,
        "longitude": 31.2357,
        "days_min": 3,
        "days_max": 4,
        "best_season": "October – April",
        "budget_usd": 70.0,
        "styles": ["heritage", "culture"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "Cairo International & Sphinx Airport", "hub_code": "CAI / SPX", "summary": "Major transcontinental hub serving Europe, Africa, Asia, and North America.", "estimated_transfer": "35–55 min by cab/bus to downtown or Giza"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Ramses Station & Cairo Metro", "hub_code": "ENR", "summary": "Egyptian National Railways connects Alexandria, Luxor, and Aswan (overnight sleeper trains); Cairo Metro spans central Cairo and Giza.", "estimated_transfer": "Metro Line 2 reaches Giza"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Go Bus & Mwasalat Misr", "hub_code": "GOBUS", "summary": "Intercity air-conditioned coaches connect Cairo with Hurghada, Sharm El-Sheikh, and Alexandria.", "estimated_transfer": "Ride-hailing apps offer reliable point-to-point city rides"},
            ],
            "local_notes": "Visit the Giza Plateau early at 8:00 AM opening for cooler desert temperatures.",
        },
        "attractions": [
            ("great-pyramids-of-giza", "Pyramids of Giza & Great Sphinx", "heritage", "Last surviving Wonder of the Ancient World on the limestone plateau overlooking Cairo.", 29.9792, 31.1342, 180),
            ("khan-el-khalili", "Khan el-Khalili & Historic Cairo", "culture", "14th-century lantern-lit spice, copper, and textile bazaar in Islamic Cairo.", 30.0477, 31.2623, 120),
        ],
    },
    {
        "slug": "cape-town-south-africa",
        "name": "Cape Town",
        "country_iso": "ZAF",
        "region_name": "Western Cape",
        "tagline": "Flat-topped sandstone cliffs crashing into two southern oceans.",
        "summary": "Cradled beneath Table Mountain's dramatic massif, Cape Town links colorful Bo-Kaap lanes and Kirstenbosch gardens with penguin-dotted Cape Peninsula coastlines.",
        "latitude": -33.9249,
        "longitude": 18.4241,
        "days_min": 4,
        "days_max": 6,
        "best_season": "November – April",
        "budget_usd": 115.0,
        "styles": ["nature", "beaches", "adventure"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "Cape Town International Airport", "hub_code": "CPT", "summary": "Direct long-haul and regional African flights plus frequent links from Johannesburg.", "estimated_transfer": "20 km · 25 min to V&A Waterfront"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Cape Town Station (Southern Line)", "hub_code": "PRASA", "summary": "Scenic coastal Southern Line runs along False Bay through Muizenberg to Simon's Town (daytime travel recommended).", "estimated_transfer": "Central CBD terminus"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "MyCiTi Rapid Transit & Intercape", "hub_code": "MYCITI", "summary": "Clean MyCiTi BRT buses serve the Waterfront, Camps Bay, and Table Mountain lower cableway; Intercape coaches link Garden Route towns.", "estimated_transfer": "Use myconnect tap card for MyCiTi"},
            ],
            "local_notes": "Table Mountain Cableway closes during high winds—aim for clear morning weather windows.",
        },
        "attractions": [
            ("table-mountain-cableway", "Table Mountain National Park", "nature", "Iconic sandstone plateau reachable by rotating aerial cableway or Platteklip Gorge trail.", -33.9628, 18.4098, 150),
            ("cape-point-peninsula", "Cape Point & Boulders Beach", "beaches", "Dramatic sea-cliff reserve meeting African penguin coves near Simon's Town.", -34.3568, 18.4960, 180),
        ],
    },
    {
        "slug": "petra-jordan",
        "name": "Petra & Wadi Rum",
        "country_iso": "JOR",
        "region_name": "Ma'an",
        "tagline": "Rose-red Nabataean canyons opening onto desert sandstone valleys.",
        "summary": "Jordan's southern wonder pairs the rock-cut facades of ancient Petra—entered through the narrow 1.2 km Siq gorge—with the Mars-like red dunes and starry camps of Wadi Rum.",
        "latitude": 30.3285,
        "longitude": 35.4444,
        "days_min": 3,
        "days_max": 4,
        "best_season": "March – May & September – November",
        "budget_usd": 125.0,
        "styles": ["heritage", "adventure", "nature"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "Queen Alia (Amman) & King Hussein (Aqaba)", "hub_code": "AMM / AQJ", "summary": "Amman serves global international routes; Aqaba offers quick Red Sea access near Wadi Rum.", "estimated_transfer": "3h south from Amman; 1.5h north from Aqaba"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "No Intercity Passenger Rail", "hub_code": "N/A", "summary": "Passenger rail is not active between Amman, Petra, and Wadi Rum; travel relies on highway coaches and private transfers.", "estimated_transfer": "Desert Highway connects Amman–Wadi Musa–Aqaba"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "JETT Tourist Coaches", "hub_code": "JETT", "summary": "Daily scheduled air-conditioned JETT buses depart Amman Abdali terminal directly for Petra Visitor Center and Wadi Rum.", "estimated_transfer": "Book seats online at least 24h prior"},
            ],
            "local_notes": "Purchase the Jordan Pass online beforehand if staying 3+ nights to bundle entry fees.",
        },
        "attractions": [
            ("petra-al-khazneh", "Petra Siq & Al-Khazneh (The Treasury)", "heritage", "Monumental 40-meter rose-sandstone facade carved by the Nabataeans over 2,000 years ago.", 30.3222, 35.4517, 240),
            ("wadi-rum-protected-area", "Wadi Rum Protected Area", "adventure", "UNESCO desert valley of towering granite inselbergs, natural arches, and Bedouin stargazing camps.", 29.5765, 35.4194, 240),
        ],
    },
    {
        "slug": "new-york-city-usa",
        "name": "New York City",
        "country_iso": "USA",
        "region_name": "New York",
        "tagline": "Five boroughs of skyline icons, waterfront parks, and neighborhood culture.",
        "summary": "From Lower Manhattan's harbor ferries and Brooklyn Bridge spans to Central Park meadows and world-renowned museums, New York pulses 24 hours a day on dense public transit.",
        "latitude": 40.7128,
        "longitude": -74.0060,
        "days_min": 4,
        "days_max": 6,
        "best_season": "April – June & September – November",
        "budget_usd": 250.0,
        "styles": ["culture", "architecture", "heritage"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "JFK, Newark (EWR) & LaGuardia (LGA)", "hub_code": "JFK / EWR / LGA", "summary": "Three major airports with AirTrain rail links (JFK/EWR) into Penn Station & Jamaica.", "estimated_transfer": "45–60 min via AirTrain + Subway/LIRR"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Penn Station, Grand Central & MTA Subway", "hub_code": "AMTRAK / MTA", "summary": "Amtrak Acela & Northeast Regional link Boston, Philadelphia, and Washington D.C.; 24/7 NYC Subway covers Manhattan, Brooklyn, Queens, and the Bronx.", "estimated_transfer": "Tap contactless card via OMNY readers"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Port Authority Terminal & MTA Buses", "hub_code": "PABT", "summary": "Regional coaches across the Northeast plus 24-hour surface buses and NYC Ferry harbor routes.", "estimated_transfer": "Direct subway transfers at Times Sq / 42 St"},
            ],
            "local_notes": "Subway + walking is usually much faster than street taxis across Midtown.",
        },
        "attractions": [
            ("central-park-manhattan", "Central Park", "nature", "843-acre landscaped urban oasis of lakes, stone bridges, and tree-lined promenades.", 40.7829, -73.9654, 150),
            ("statue-of-liberty-harbor", "Statue of Liberty & Ellis Island", "heritage", "Harbor ferry excursion from Battery Park exploring historic immigration halls and skyline views.", 40.6892, -74.0445, 180),
        ],
    },
    {
        "slug": "cusco-machu-picchu-peru",
        "name": "Cusco & Machu Picchu",
        "country_iso": "PER",
        "region_name": "Cusco",
        "tagline": "High-Andean Inca stonework leading to cloud-forest citadel ridges.",
        "summary": "Once the capital of the Inca Empire, Cusco's cobblestone plazas and Sacred Valley terraces lead by scenic mountain rail along the Urubamba River to Machu Picchu.",
        "latitude": -13.5319,
        "longitude": -71.9675,
        "days_min": 4,
        "days_max": 6,
        "best_season": "May – September (Dry Andean Season)",
        "budget_usd": 110.0,
        "styles": ["heritage", "adventure", "nature"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "Alejandro Velasco Astete Airport", "hub_code": "CUZ", "summary": "Frequent 1h 20m domestic flights from Lima (LIM) across the Andes.", "estimated_transfer": "15 min to Cusco Plaza de Armas"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Ollantaytambo & Poroy (PeruRail / Inca Rail)", "hub_code": "PERURAIL", "summary": "Panoramic Vistadome and Expedition trains wind through the Sacred Valley gorge to Aguas Calientes (Machu Picchu Pueblo).", "estimated_transfer": "25-min Consettur shuttle bus up to citadel gate"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Terminal Terrestre Cusco & Consettur", "hub_code": "CRUZ DEL SUR", "summary": "Long-distance sleeper coaches connect Arequipa, Puno (Lake Titicaca), and Lima; hairpin shuttle buses climb from Aguas Calientes.", "estimated_transfer": "Acclimatize 1–2 days in Sacred Valley (2,800 m)"},
            ],
            "local_notes": "Machu Picchu entry circuits & train seats sell out months in advance during June–August.",
        },
        "attractions": [
            ("machu-picchu-citadel", "Machu Picchu Historic Sanctuary", "heritage", "15th-century granite Inca citadel poised on a misty mountain saddle above the Urubamba River.", -13.1631, -72.5450, 240),
            ("sacsayhuaman-cusco", "Sacsayhuamán & Plaza de Armas", "heritage", "Cyclopean zig-zagging limestone walls overlooking Cusco's terracotta rooftops.", -13.5097, -71.9817, 120),
        ],
    },
    {
        "slug": "queenstown-new-zealand",
        "name": "Queenstown & Fiordland",
        "country_iso": "NZL",
        "region_name": "Otago",
        "tagline": "Glacial fjords, emerald alpine lakes, and Southern Alps trails.",
        "summary": "Framed by The Remarkables mountain range along Lake Wakatipu, Queenstown serves as New Zealand's alpine adventure and Fiordland Milford Sound touring base.",
        "latitude": -45.0312,
        "longitude": 168.6626,
        "days_min": 4,
        "days_max": 6,
        "best_season": "December – April & June – August",
        "budget_usd": 175.0,
        "styles": ["nature", "adventure"],
        "transit": {
            "flights": [
                {"mode": "Flight", "hub_name": "Queenstown Airport", "hub_code": "ZQN", "summary": "Spectacular mountain approach with direct flights from Auckland, Wellington, Christchurch, and eastern Australia.", "estimated_transfer": "15 min via Orbus Route 1"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "No Rail in Queenstown (Nearest: Greymouth/Picton)", "hub_code": "N/A", "summary": "New Zealand's South Island scenic trains (TranzAlpine) operate further north between Christchurch and Greymouth; Queenstown relies on scenic coaches & flights.", "estimated_transfer": "Vintage TSS Earnslaw steamship crosses Lake Wakatipu"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "InterCity Coaches & Orbus Queenstown", "hub_code": "INTERCITY", "summary": "Daily scenic coaches linking Mount Cook, Christchurch, Te Anau, and Milford Sound, plus NZD $2–$5 local Orbus routes.", "estimated_transfer": "Milford Sound day coaches depart early morning"},
            ],
            "local_notes": "Check alpine road weather alerts before driving toward Milford Sound or Crown Range.",
        },
        "attractions": [
            ("milford-sound-piopiotahi", "Milford Sound (Piopiotahi)", "nature", "Dramatic glacially carved fjord flanked by Mitre Peak and cascading rainforest waterfalls.", -44.6414, 167.8974, 240),
            ("skyline-bob-peak-lake-wakatipu", "Bob's Peak & Lake Wakatipu", "adventure", "Panoramic gondola ridge and lakeside trail overlooking The Remarkables.", -45.0258, 168.6531, 120),
        ],
    },
    build_india_destination_entry(
        slug="hyderabad-india",
        name="Hyderabad",
        region_name="Telangana",
        tagline="Qutb Shahi citadels, Deccan bazaars, and aromatic culinary heritage.",
        summary="Telangana's capital blends 16th-century granite fortresses, pearl and bangle bazaars around Charminar, serene Hussain Sagar lakeside promenades, and thriving tech districts.",
        latitude=17.3850,
        longitude=78.4867,
        days_min=2,
        days_max=4,
        best_season="October – February",
        budget_usd=48.0,
        styles=["heritage", "culture", "food"],
        transit={
            "flights": [
                {"mode": "Flight", "hub_name": "Rajiv Gandhi International Airport", "hub_code": "HYD", "summary": "Major South Indian international and domestic hub with direct flights across India, Gulf, Europe, and Singapore.", "estimated_transfer": "24 km · 40 min via PVNR Expressway / Pushpak Airport Liner"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Secunderabad & Hyderabad Deccan (Nampally)", "hub_code": "SC", "summary": "Vande Bharat, Shatabdi, and express rail links to Bengaluru, Chennai, Vijayawada, Mumbai, and New Delhi.", "estimated_transfer": "Connected directly by Hyderabad Metro Rail"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Mahatma Gandhi Bus Station (MGBS)", "hub_code": "TGSRTC", "summary": "Frequent TGSRTC Garuda/Rajdhani AC coaches across Telangana, Andhra Pradesh, Karnataka, and Maharashtra.", "estimated_transfer": "Direct Metro interchange at MGBS"},
            ],
            "local_notes": "Use Hyderabad Metro for cross-city hops and visit Old City monuments early morning before bazaar crowds.",
        },
        attractions=[
            ("charminar-laad-bazaar", "Charminar & Laad Bazaar", "heritage", "Iconic 1591 four-minaret monument framed by historic bangle and spice lanes.", 17.3616, 78.4747, 90),
            ("golconda-fort-hyderabad", "Golconda Fort", "heritage", "Sprawling medieval granite citadel famous for acoustic engineering and sunset ramparts.", 17.3833, 78.4011, 150),
            ("salar-jung-museum", "Salar Jung Museum", "culture", "Riverside museum housing one of India's largest single-family art and manuscript collections.", 17.3714, 78.4804, 120),
        ],
    ),
    build_india_destination_entry(
        slug="hampi-india",
        name="Hampi",
        region_name="Karnataka",
        tagline="UNESCO boulder-strewn river valley of Vijayanagara stone temples.",
        summary="Scattered across granite tors beside the Tungabhadra River, Hampi preserves the grand 14th-century Vijayanagara Empire capitals, carved stone chariots, and sunrise hilltops.",
        latitude=15.3350,
        longitude=76.4600,
        days_min=2,
        days_max=3,
        best_season="October – February",
        budget_usd=38.0,
        styles=["heritage", "spiritual", "nature"],
        transit={
            "flights": [
                {"mode": "Flight", "hub_name": "Jindal Vijaynagar Airport (Toranagallu) / Hubballi", "hub_code": "VDY", "summary": "Regional flights from Bengaluru and Hyderabad into VDY (~35 km) or wider connections via Hubballi (HBX).", "estimated_transfer": "35 km · 50 min taxi from VDY"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Hosapete Junction", "hub_code": "HPT", "summary": "Overnight Hampi Express from Bengaluru and daily trains from Hyderabad and Hubballi.", "estimated_transfer": "13 km · 25 min auto/bus to Hampi Bazaar"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Hosapete & Hampi KSRTC Stand", "hub_code": "KSRTC", "summary": "Overnight KSRTC Airavat sleeper buses from Bengaluru, Mysuru, Goa, and Hyderabad.", "estimated_transfer": "Frequent local shuttles between Hosapete and Hampi"},
            ],
            "local_notes": "Rent bicycles or e-rickshaws to explore the Royal Enclosure and Vittala Temple complex.",
        },
        attractions=[
            ("virupaksha-temple-hampi", "Virupaksha Temple", "spiritual", "Living 7th-century-origin Shiva temple with towering gopuram overlooking Hampi Bazaar.", 15.3350, 76.4586, 90),
            ("vittala-temple-stone-chariot", "Vijaya Vittala Temple & Stone Chariot", "heritage", "Masterpiece Vijayanagara complex famed for musical pillars and the sculpted granite chariot.", 15.3422, 76.4754, 120),
            ("matanga-hill-sunrise", "Matanga Hill", "nature", "Short rocky climb rewarding travelers with panoramic sunrise views over boulder ruins.", 15.3324, 76.4648, 90),
        ],
    ),
    build_india_destination_entry(
        slug="coorg-india",
        name="Coorg (Kodagu)",
        region_name="Karnataka",
        tagline="Misty coffee estates, rainforest waterfalls, and Kodava hospitality.",
        summary="High in the Western Ghats of southern Karnataka, Kodagu offers emerald arabica plantations, misty viewpoints around Madikeri, Tibetan monastery architecture, and river rafting.",
        latitude=12.4244,
        longitude=75.7382,
        days_min=2,
        days_max=4,
        best_season="October – May",
        budget_usd=52.0,
        styles=["nature", "adventure", "culture"],
        transit={
            "flights": [
                {"mode": "Flight", "hub_name": "Kannur (CNN) & Mangaluru (IXE) Airports", "hub_code": "CNN", "summary": "Closest domestic/international airports at Kannur (~95 km) and Mangaluru (~140 km), plus Bengaluru (BLR).", "estimated_transfer": "2.5–3h hill drive from Kannur"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Mysuru Junction", "hub_code": "MYS", "summary": "Shatabdi and Vande Bharat rail connections from Bengaluru and Chennai.", "estimated_transfer": "118 km · 2.5–3h road ascent to Madikeri"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Madikeri KSRTC Bus Stand", "hub_code": "KSRTC", "summary": "Frequent KSRTC Flybus and Airavat coaches from Bengaluru, Mysuru, and Mangaluru.", "estimated_transfer": "Central Madikeri hub"},
            ],
            "local_notes": "Monsoon months (June–August) bring lush waterfalls with heavy mist; carry rain protection.",
        },
        attractions=[
            ("abbey-falls-madikeri", "Abbey Falls", "nature", "Cascading Western Ghats waterfall tucked inside private coffee and spice estates.", 12.4586, 75.7168, 75),
            ("rajas-seat-madikeri", "Raja's Seat", "nature", "Hilltop garden pavilion overlooking layered Kodagu valleys at sunrise and sunset.", 12.4150, 75.7380, 60),
            ("namdroling-monastery-bylakuppe", "Namdroling Monastery (Golden Temple)", "spiritual", "Serene Tibetan Buddhist monastery complex near Kushalnagar with ornate golden murals.", 12.4326, 75.9675, 90),
        ],
    ),
    build_india_destination_entry(
        slug="rishikesh-india",
        name="Rishikesh",
        region_name="Uttarakhand",
        tagline="Ganga white-water rafting, suspension bridges, and Himalayan yoga ashrams.",
        summary="Where the emerald Ganges leaves the Shivalik foothills, Rishikesh pairs Grade III–IV river rafting and bungee jumping in Shivpuri with serene evening Ganga Aarti and riverside ashrams.",
        latitude=30.0869,
        longitude=78.2676,
        days_min=2,
        days_max=4,
        best_season="September – November & February – May",
        budget_usd=42.0,
        styles=["adventure", "spiritual", "nature"],
        transit={
            "flights": [
                {"mode": "Flight", "hub_name": "Jolly Grant Airport, Dehradun", "hub_code": "DED", "summary": "Closest domestic airport 20 km west with daily flights from Delhi, Mumbai, Bengaluru, and Jaipur.", "estimated_transfer": "35 min taxi or shuttle to Tapovan / Laxman Jhula"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Yog Nagari Rishikesh & Haridwar Junction", "hub_code": "YNRK / HW", "summary": "Shatabdi, Vande Bharat, and overnight expresses into Haridwar (24 km) and direct trains to Rishikesh.", "estimated_transfer": "40 min Vikram auto or bus from Haridwar"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Rishikesh ISBT & Nepali Farm", "hub_code": "UTC", "summary": "Frequent Uttarakhand Transport AC Volvo & express buses from Delhi ISBT Kashmere Gate (5–6h).", "estimated_transfer": "Direct local autos to Tapovan & Ram Jhula"},
            ],
            "local_notes": "Book river rafting only with licensed Uttarakhand Tourism operators and avoid monsoon rafting closures (July–August).",
        },
        attractions=[
            ("shivpuri-river-rafting", "Shivpuri Ganga River Rafting", "adventure", "Official 16 km white-water rafting stretch with Roller Coaster and Golf Course rapids.", 30.1384, 78.3894, 180),
            ("laxman-jhula-ram-jhula", "Ram Jhula & Tapovan Riverfront", "spiritual", "Iconic pedestrian suspension bridge linking Swarg Ashram temples, cafes, and yoga halls.", 30.1235, 78.3145, 90),
            ("triveni-ghat-ganga-aarti", "Triveni Ghat Ganga Aarti", "spiritual", "Revered riverfront confluence hosting sunset diya lamps and devotional chants.", 30.1038, 78.2995, 75),
        ],
    ),
    build_india_destination_entry(
        slug="manali-india",
        name="Manali & Solang Valley",
        region_name="Himachal Pradesh",
        tagline="Snow sports, paragliding ridges, and high-altitude Atal Tunnel valleys.",
        summary="Set along the Beas River in Kullu Valley, Manali is India's classic alpine base for Solang Valley paragliding, winter skiing, cedar-forest temples, and road trips through the Atal Tunnel.",
        latitude=32.2432,
        longitude=77.1892,
        days_min=3,
        days_max=5,
        best_season="March – June & December – February (Snow)",
        budget_usd=50.0,
        styles=["adventure", "nature", "culture"],
        transit={
            "flights": [
                {"mode": "Flight", "hub_name": "Kullu–Manali Airport, Bhuntar", "hub_code": "KUU", "summary": "Regional Himalayan airport 50 km south with flights from Delhi and Chandigarh.", "estimated_transfer": "1.5h scenic valley drive to Manali Mall Road"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Chandigarh Junction (Nearest Broad Gauge)", "hub_code": "CDG", "summary": "Vande Bharat and Shatabdi trains from New Delhi connect to overnight highway coaches into Kullu–Manali.", "estimated_transfer": "7–8h mountain highway drive from Chandigarh"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Manali HRTC Bus Stand", "hub_code": "HRTC", "summary": "Overnight HRTC Himsuta Volvo coaches directly from Delhi ISBT Kashmere Gate and Chandigarh.", "estimated_transfer": "Central Mall Road arrival"},
            ],
            "local_notes": "Check Rohtang/Atal Tunnel weather advisories in winter and use licensed adventure operators in Solang Valley.",
        },
        attractions=[
            ("solang-valley-adventure", "Solang Valley Paragliding & Snow Point", "adventure", "High-meadow adventure hub offering tandem paragliding, ropeway rides, zorbing, and winter skiing.", 32.3161, 77.1574, 180),
            ("hadimba-devi-temple-manali", "Hadimba Devi Cedar Temple", "heritage", "1553 pagoda-roofed wooden shrine nestled inside ancient Dhungri deodar forest.", 32.2484, 77.1807, 60),
            ("atal-tunnel-sissu", "Atal Tunnel & Sissu Waterfall", "nature", "9 km Himalayan engineering marvel opening into Lahaul's dramatic glacial valley and Sissu lake.", 32.4785, 77.1318, 180),
        ],
    ),
    build_india_destination_entry(
        slug="andaman-havelock-india",
        name="Andaman & Havelock",
        region_name="Andaman and Nicobar Islands",
        tagline="Coral reef scuba diving, turquoise lagoons, and island heritage.",
        summary="In the Bay of Bengal, Sri Vijaya Puram and Swaraj Dweep (Havelock Island) offer PADI-certified scuba diving, sea walking, kayaking through mangroves, and Asia's cleanest white-sand beaches.",
        latitude=11.9761,
        longitude=92.9876,
        days_min=4,
        days_max=6,
        best_season="November – April",
        budget_usd=68.0,
        styles=["beaches", "adventure", "nature"],
        transit={
            "flights": [
                {"mode": "Flight", "hub_name": "Veer Savarkar International Airport", "hub_code": "IXZ", "summary": "Direct flights from Chennai, Kolkata, Bengaluru, Hyderabad, and New Delhi.", "estimated_transfer": "15 min cab to Haddo Jetty for Swaraj Dweep ferries"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Inter-Island Catamaran Ferries (No Rail)", "hub_code": "DSS / MAKRUZZ", "summary": "Island archipelago with no rail; Makruzz, Nautika, and Govt. ferries connect Port Blair, Havelock, and Neil Island.", "estimated_transfer": "90-min high-speed catamaran crossing"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "STS Island Buses & Jetty Shuttles", "hub_code": "STS", "summary": "State Transport buses and auto-rickshaws connect Havelock Jetty, Govind Nagar, and Radhanagar Beach.", "estimated_transfer": "Book ferry seats in advance during Dec–Jan"},
            ],
            "local_notes": "Keep printed ferry tickets and valid photo ID handy at island jetties; mobile data can be patchy on outer reefs.",
        },
        attractions=[
            ("radhanagar-beach-havelock", "Radhanagar Beach (Swaraj Dweep)", "beaches", "Blue Flag-certified crescent beach framed by coastal rainforest and calm sunset swells.", 11.9845, 92.9508, 150),
            ("elephant-beach-scuba-snorkelling", "Elephant Beach Scuba & Water Sports", "adventure", "Shallow coral reef lagoon famous for beginner scuba diving, snorkelling, and sea walking.", 11.9936, 92.9442, 180),
            ("cellular-jail-port-blair", "Cellular Jail National Memorial", "heritage", "Historic colonial-era freedom struggle memorial in Sri Vijaya Puram with evening light-and-sound show.", 11.6742, 92.7478, 120),
        ],
    ),
    build_india_destination_entry(
        slug="tirupati-india",
        name="Tirupati & Tirumala",
        region_name="Andhra Pradesh",
        tagline="Sacred Seven Hills pilgrimage shrine, waterfalls, and Vijayanagara forts.",
        summary="Nestled beside the Seshachalam Biosphere hills in southern Andhra Pradesh, Tirupati welcomes millions of pilgrims to Tirumala while offering Talakona rainforest waterfalls and Chandragiri Fort.",
        latitude=13.6288,
        longitude=79.4192,
        days_min=2,
        days_max=3,
        best_season="September – March",
        budget_usd=36.0,
        styles=["spiritual", "heritage", "nature"],
        transit={
            "flights": [
                {"mode": "Flight", "hub_name": "Tirupati International Airport", "hub_code": "TIR", "summary": "Direct flights from Hyderabad, Bengaluru, Chennai, Vijayawada, and New Delhi.", "estimated_transfer": "25 min cab or APSRTC shuttle to Tirupati town"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Tirupati Main & Renigunta Junction", "hub_code": "TPTY / RU", "summary": "Vande Bharat, Tirumala Express, and major South-Central rail links across India.", "estimated_transfer": "Walkable to APSRTC Central Bus Stand for Tirumala ghat buses"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Tirupati Central Bus Stand (APSRTC)", "hub_code": "APSRTC", "summary": "Continuous APSRTC Sapthagiri ghat buses climbing to Tirumala every few minutes, plus interstate coaches.", "estimated_transfer": "45-min scenic ghat ascent to Tirumala"},
            ],
            "local_notes": "Pre-book Darshan slots on the official TTD portal (ttdevasthanams.ap.gov.in) well ahead of travel.",
        },
        attractions=[
            ("tirumala-venkateswara-temple", "Sri Venkateswara Swamy Temple, Tirumala", "spiritual", "Ancient hilltop Dravidian temple atop the seven Seshachalam peaks.", 13.6833, 79.3472, 240),
            ("talakona-waterfalls-tirupati", "Talakona Waterfall & Forest Reserve", "nature", "Andhra Pradesh's highest waterfall (82 m) inside Seshachalam Biosphere Reserve.", 13.8124, 79.1984, 150),
            ("chandragiri-fort-tirupati", "Chandragiri Fort & Raja Mahal", "heritage", "11th-century hill fort and Indo-Saracenic palace museum of the Vijayanagara rulers.", 13.5847, 79.3186, 90),
        ],
    ),
    build_india_destination_entry(
        slug="araku-vizag-india",
        name="Visakhapatnam & Araku Valley",
        region_name="Andhra Pradesh",
        tagline="Rushikonda surf beaches, limestone caves, and Eastern Ghats coffee valleys.",
        summary="Connecting the Bay of Bengal coast with the misty Alluri Sitharama Raju highlands, Vizag & Araku combine Rushikonda water sports and coastal museums with Borra Caves and tribal coffee estates.",
        latitude=17.6868,
        longitude=83.2185,
        days_min=3,
        days_max=4,
        best_season="October – March",
        budget_usd=44.0,
        styles=["nature", "beaches", "adventure"],
        transit={
            "flights": [
                {"mode": "Flight", "hub_name": "Visakhapatnam International Airport", "hub_code": "VTZ", "summary": "Frequent flights from Hyderabad, Bengaluru, Chennai, Delhi, Kolkata, and Singapore.", "estimated_transfer": "25 min cab to Beach Road & Railway Station"},
            ],
            "trains": [
                {"mode": "Train", "hub_name": "Visakhapatnam Junction (Vistadome to Araku)", "hub_code": "VSKP", "summary": "Vande Bharat and coastal expresses from Hyderabad/Chennai, plus the glass-roofed Vistadome train through 58 tunnels to Araku.", "estimated_transfer": "4h scenic ghat rail journey to Araku Valley"},
            ],
            "buses": [
                {"mode": "Bus", "hub_name": "Dwaraka Bus Station (APSRTC)", "hub_code": "APSRTC", "summary": "APSRTC Amaravati & Indra AC coaches across Andhra Pradesh and Telangana, plus hill buses to Paderu & Araku.", "estimated_transfer": "Direct local buses to Rushikonda & Kailasagiri"},
            ],
            "local_notes": "Book the Visakhapatnam–Araku Vistadome coach early on IRCTC for panoramic Eastern Ghats tunnel views.",
        },
        attractions=[
            ("rushikonda-beach-water-sports", "Rushikonda Beach Water Sports & Surf", "adventure", "Blue Flag coastal bay offering surfing lessons, kayaking, speedboats, and jet skiing.", 17.7824, 83.3853, 150),
            ("borra-caves-araku", "Borra Caves & Ananthagiri Coffee Hills", "nature", "Million-year-old karst limestone caverns with stalactite formations en route to Araku.", 18.2804, 83.0389, 120),
            ("rk-beach-submarine-museum", "RK Beach & INS Kursura Submarine Museum", "heritage", "Decommissioned Indian Navy submarine museum set right on Visakhapatnam's waterfront.", 17.7172, 83.3302, 90),
        ],
    ),
    *INDIA_EXPANSION_DESTINATIONS,
    *SHIRDI_AND_NEARBY_DESTINATIONS,
    *INTERNATIONAL_EXTRA_DESTINATIONS,
]
