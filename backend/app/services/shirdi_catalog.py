"""
Verified Shirdi (Ahilyanagar District, Maharashtra, India) Pilgrimage Destination,
9 Core Attractions, Transportation Connectivity, and Nearby Regional Destinations
(Shani Shingnapur & Nashik-Trimbakeshwar).
"""

SHIRDI_SOURCE_URL = "https://sai.org.in/"
SHIRDI_WIKI_URL = "https://en.wikipedia.org/wiki/Shirdi"

SHIRDI_IMAGE_BY_SLUG: dict[str, str] = {
    "shirdi-india": "/images/destinations/shirdi.jpg",
    "shani-shingnapur-india": "/images/destinations/shirdi.jpg",
    "nashik-trimbakeshwar-india": "/images/destinations/hampi.jpg",
}

SHIRDI_AND_NEARBY_DESTINATIONS: list[dict] = [
    {
        "slug": "shirdi-india",
        "name": "Shirdi",
        "country_iso": "IND",
        "region_name": "Maharashtra",
        "district_name": "Ahilyanagar",
        "tagline": "Sacred town of Shri Sai Baba in Ahilyanagar, Maharashtra, welcoming pilgrims of all faiths.",
        "summary": (
            "Located in Rahata taluka of Ahilyanagar (formerly Ahmednagar) district in Maharashtra, "
            "Shirdi is one of India's most revered spiritual and cultural pilgrimage towns. It was the "
            "home of the 19th-century saint Shri Sai Baba, whose teachings of 'Sabka Malik Ek' (One God "
            "governs all) and 'Shraddha and Saburi' (Faith and Patience) draw millions of devotees each "
            "year to the Shri Sai Baba Samadhi Mandir, Dwarkamai, Chavadi, Gurusthan, and Lendi Baug."
        ),
        "historical_background": (
            "Historically a quiet agricultural village in Ahmednagar (renamed Ahilyanagar) district, "
            "Shirdi rose to spiritual prominence in the mid-19th century when a young ascetic—later "
            "revered as Shri Sai Baba—arrived around 1858 and remained until his Mahasamadhi on "
            "15 October 1918. Living in a dilapidated mosque he named Dwarkamai, Sai Baba served villagers "
            "irrespective of caste or religion, tended a perpetual fire (Dhuni), watered Lendi Baug, "
            "and walked to Chavadi on alternate nights. Following 1918, his resting place at Booty Wada "
            "became the Shri Sai Baba Samadhi Mandir, managed today by the Shri Sai Baba Sansthan Trust (Shirdi)."
        ),
        "why_visit": [
            "Pay homage at Shri Sai Baba Samadhi Mandir, Dwarkamai, Chavadi, Gurusthan, and Lendi Baug.",
            "Experience the Thursday evening Palkhi procession and four daily Aartis (Kakad, Madhyan, Dhoop, Shej).",
            "Visit nearby Shani Shingnapur (~72 km) and Trimbakeshwar Jyotirlinga / Nashik (~87 km) on a Maharashtra pilgrimage trail.",
        ],
        "local_experiences": [
            "Attend early-morning Kakad Aarti or evening Dhoop Aarti inside the Samadhi Mandir (pre-book passes on sai.org.in).",
            "Witness the traditional Thursday Palkhi procession between Samadhi Mandir, Dwarkamai, and Chavadi.",
            "Share a community meal at the Shri Sai Prasadalaya, one of India's largest solar-assisted pilgrimage kitchens.",
        ],
        "food_and_cuisine": [
            "Shri Sai Prasadalaya community meals (simple Maharashtrian thali served daily for pilgrims).",
            "Traditional Maharashtrian vegetarian fare: Pithla Bhakri, Sabudana Khichdi, Misal Pav, and Puran Poli.",
            "Guava and fresh farm produce from surrounding Rahata and Pravara river orchards.",
        ],
        "culture_and_traditions": (
            "Shirdi embodies interfaith harmony rooted in Shri Sai Baba's teachings of 'Sabka Malik Ek' "
            "and 'Shraddha aur Saburi'. Major annual festivals include Ram Navami, Guru Purnima, and "
            "Vijayadashami (Sai Baba Punyatithi). Dress modestly inside shrine precincts, deposit footwear "
            "and phones at official Sansthan counters, and follow temple queue guidelines."
        ),
        "transportation_info": (
            "Air: Shirdi International Airport (SAG) at Kakadi is ~14 km from the temple with domestic flights from Delhi, Mumbai, Hyderabad, Bengaluru, and Chennai. "
            "Rail: Sainagar Shirdi Railway Station (SNSI) is ~3 km from the temple; Kopargaon (KPG, ~16 km) and Manmad Junction (MMR, ~58 km) offer wider national rail connectivity. "
            "Road & Bus: Frequent MSRTC Shivshahi/express and private buses connect Shirdi with Pune (~185 km via SH-60/NH-60), Mumbai (~240 km via Samruddhi Mahamarg / NH-160), Nashik (~87 km), and Chhatrapati Sambhajinagar (~110 km)."
        ),
        "travel_tips": [
            "Book Darshan, Aarti passes, and Sansthan Bhakta Niwas rooms only through the official Shri Sai Baba Sansthan Trust portal (online.sai.org.in) to avoid touts.",
            "Accommodation options range from official Sansthan complexes (Sai Ashram Bhakta Niwas, Dwarawati, Bhakta Niwasthan) to budget lodges and family hotels along Nagar–Manmad Road.",
            "Thursdays, weekends, and major festivals (Ram Navami, Guru Purnima, Vijayadashami) have significantly longer darshan queues.",
            "Cameras, mobile phones, and leather items are not permitted inside the Samadhi Mandir sanctum; use official free/nominal Sansthan cloakrooms.",
        ],
        "faqs": [
            {
                "question": "What is the best time to visit Shirdi?",
                "answer": "October to March offers pleasant weather (15°C–30°C) for walking between temple sites. Shirdi is open year-round, with major celebrations on Ram Navami, Guru Purnima, and Vijayadashami.",
            },
            {
                "question": "How many days are needed for Shirdi and nearby temples?",
                "answer": "1 to 2 days comfortably covers all Shirdi shrines (Samadhi Mandir, Dwarkamai, Chavadi, Gurusthan, Lendi Baug, Khandoba Temple, Dixit Wada Museum). Plan 2–3 days if combining Shani Shingnapur and Nashik/Trimbakeshwar.",
            },
            {
                "question": "Which airport and railway station serve Shirdi?",
                "answer": "Shirdi Airport (SAG) at Kakadi (~14 km) is the closest airport, and Sainagar Shirdi (SNSI, ~3 km) is the closest railway station, backed by Kopargaon (16 km) and Manmad (58 km).",
            },
        ],
        "latitude": 19.7667,
        "longitude": 74.4767,
        "days_min": 1,
        "days_max": 2,
        "best_season": "October – March (Pleasant Weather; Year-Round Pilgrimage)",
        "budget_usd": 36.0,
        "styles": ["spiritual", "heritage", "culture"],
        "transit": {
            "flights": [
                {
                    "mode": "Flight",
                    "hub_name": "Shirdi International Airport (Kakadi)",
                    "hub_code": "SAG",
                    "summary": "Domestic airport ~14 km southwest of Shirdi temple with direct flights from Delhi, Mumbai, Hyderabad, Bengaluru, and Chennai.",
                    "estimated_transfer": "14 km · 25 min cab or Sansthan shuttle",
                },
                {
                    "mode": "Flight",
                    "hub_name": "Nashik (ISK) & Chhatrapati Sambhajinagar (IXU)",
                    "hub_code": "ISK / IXU",
                    "summary": "Alternative regional airports ~90–115 km away when SAG flights are full.",
                    "estimated_transfer": "2–2.5h highway drive",
                },
            ],
            "trains": [
                {
                    "mode": "Train",
                    "hub_name": "Sainagar Shirdi Railway Station",
                    "hub_code": "SNSI",
                    "summary": "Terminal station ~3 km from Samadhi Mandir served by Vande Bharat (from Mumbai CSMT), Sainagar Expresses, and special pilgrimage trains.",
                    "estimated_transfer": "3 km · 10 min auto/e-rickshaw or Sansthan bus",
                },
                {
                    "mode": "Train",
                    "hub_name": "Kopargaon & Manmad Junction",
                    "hub_code": "KPG / MMR",
                    "summary": "Major broad-gauge stations at 16 km (Kopargaon) and 58 km (Manmad) offering high-frequency trains across India.",
                    "estimated_transfer": "25 min from Kopargaon · 1h 15m from Manmad",
                },
            ],
            "buses": [
                {
                    "mode": "Bus",
                    "hub_name": "Shirdi MSRTC Bus Stand",
                    "hub_code": "MSRTC",
                    "summary": "Frequent MSRTC Shivshahi, Hirkani, and ordinary buses plus private coaches from Pune (~185 km), Mumbai (~240 km), Nashik (~87 km), and Ahilyanagar (~83 km).",
                    "estimated_transfer": "500 m walk to Samadhi Mandir Gate",
                },
            ],
            "local_notes": "Most Shirdi shrines (Samadhi Mandir, Dwarkamai, Chavadi, Gurusthan, Lendi Baug) lie within a compact pedestrian complex; use official Sansthan shuttles from Sainagar station.",
        },
        "attractions": [
            {
                "slug": "shri-sai-baba-samadhi-mandir",
                "name": "Shri Sai Baba Samadhi Mandir",
                "category": "spiritual",
                "subcategory": "Pilgrimage Shrine",
                "address_text": "Samadhi Mandir Complex, Shirdi, Ahilyanagar, Maharashtra 423109",
                "description": (
                    "The central marble shrine in Shirdi housing the sacred Samadhi of Shri Sai Baba. "
                    "Originally constructed as Booty Wada by Nagpur millionaire Gopalrao Booty, it became "
                    "Sai Baba's final resting place in October 1918 and features his Italian marble statue."
                ),
                "history_significance": (
                    "Built in 1918 around the Samadhi of Shri Sai Baba, the complex is administered by the "
                    "Shri Sai Baba Sansthan Trust and hosts four daily Aartis (Kakad, Madhyan, Dhoop, Shej)."
                ),
                "latitude": 19.7663,
                "longitude": 74.4769,
                "duration_minutes": 120,
                "opening_hours_notes": "Daily ~4:00 AM (Kakad Aarti) to ~10:30 PM (Shej Aarti); verify festival/Aarti slots on sai.org.in.",
                "entry_fee_notes": "Free general darshan; optional paid Mukh/VIP Darshan & Aarti passes via official sai.org.in portal.",
                "accessibility_notes": "Wheelchair ramps, senior-citizen/divyang queue assistance, and lifts available via Sansthan helpdesk.",
                "facilities": ["Cloakroom", "Footwear Counter", "Drinking Water", "Prasadalaya Nearby", "Wheelchair Access", "Medical Aid"],
                "visitor_rules": "Modest dress advised; mobile phones, cameras, and bags must be deposited at official counters.",
                "photography_rules": "Photography and mobile cameras are strictly prohibited inside the Samadhi Mandir.",
                "website_url": SHIRDI_SOURCE_URL,
            },
            {
                "slug": "dwarkamai-shirdi",
                "name": "Dwarkamai",
                "category": "spiritual",
                "subcategory": "Historic Shrine & Dhuni",
                "address_text": "Near Samadhi Mandir Complex, Shirdi, Ahilyanagar, Maharashtra 423109",
                "description": (
                    "The modest former mosque where Shri Sai Baba lived for nearly 60 years, welcomed "
                    "visitors of every background, and kept the sacred perpetual fire (Dhuni) burning."
                ),
                "history_significance": (
                    "Inside Dwarkamai stand the sacred Dhuni (continuous fire), the stone slab on which Sai Baba "
                    "used to sit, the grinding stone (Jata), and earthen pots—central to Shri Sai Satcharitra."
                ),
                "latitude": 19.7669,
                "longitude": 74.4766,
                "duration_minutes": 45,
                "opening_hours_notes": "Open daily during Sansthan temple hours (~5:00 AM – 10:00 PM; verify locally).",
                "entry_fee_notes": "Free entry.",
                "accessibility_notes": "Ground-level access within the main Sansthan pedestrian complex.",
                "facilities": ["Queue Shelters", "Drinking Water", "Udi (Sacred Ash) Counter Nearby"],
                "photography_rules": "Photography prohibited inside the sanctum.",
                "website_url": SHIRDI_SOURCE_URL,
            },
            {
                "slug": "chavadi-shirdi",
                "name": "Chavadi",
                "category": "spiritual",
                "subcategory": "Historic Shrine",
                "address_text": "Beside Dwarkamai, Shirdi, Ahilyanagar, Maharashtra 423109",
                "description": (
                    "A historic two-part hall a few steps from Dwarkamai where Shri Sai Baba slept on "
                    "alternate nights during his final decade, celebrated with the Thursday evening Palkhi procession."
                ),
                "history_significance": (
                    "Chavadi preserves Sai Baba's wooden bed, white chair, and devotional portrait; every "
                    "Thursday evening, devotees carry Baba's palanquin and padukas from Samadhi Mandir to Chavadi."
                ),
                "latitude": 19.7666,
                "longitude": 74.4761,
                "duration_minutes": 30,
                "opening_hours_notes": "Open daily (~5:00 AM – 9:30 PM; verify Thursday Palkhi crowd timings).",
                "entry_fee_notes": "Free entry.",
                "accessibility_notes": "Accessible on foot within the temple complex.",
                "facilities": ["Footwear & Cloakroom Access via Main Complex"],
                "photography_rules": "Photography restricted inside the shrine.",
                "website_url": SHIRDI_SOURCE_URL,
            },
            {
                "slug": "gurusthan-shirdi",
                "name": "Gurusthan",
                "category": "spiritual",
                "subcategory": "Sacred Neem Courtyard",
                "address_text": "Temple Complex Courtyard, Shirdi, Ahilyanagar, Maharashtra 423109",
                "description": (
                    "The serene courtyard beneath an ancient Neem tree where a 16-year-old Sai Baba was "
                    "first spotted in deep meditation by Shirdi villagers in the 1850s."
                ),
                "history_significance": (
                    "Sai Baba revered this spot as the seat of his Guru. It houses a marble shrine with "
                    "Sai Baba's padukas, a Shiva Linga, and Nandi beneath the Neem canopy."
                ),
                "latitude": 19.7661,
                "longitude": 74.4763,
                "duration_minutes": 30,
                "opening_hours_notes": "Open daily (~5:00 AM – 10:00 PM).",
                "entry_fee_notes": "Free entry.",
                "accessibility_notes": "Flat paved courtyard accessible to seniors and wheelchairs.",
                "facilities": ["Shaded Courtyard", "Drinking Water"],
                "photography_rules": "Follow Sansthan no-camera policy inside the shrine.",
                "website_url": SHIRDI_SOURCE_URL,
            },
            {
                "slug": "lendi-baug-shirdi",
                "name": "Lendi Baug",
                "category": "nature",
                "subcategory": "Sacred Garden",
                "address_text": "Opposite Samadhi Mandir Complex, Shirdi, Ahilyanagar, Maharashtra 423109",
                "description": (
                    "A tranquil walled garden that Shri Sai Baba visited twice daily to water plants "
                    "and rest, featuring the perpetually lit Nanda Deep lamp and Datta Mandir."
                ),
                "history_significance": (
                    "Named after the seasonal Lendi stream, this garden preserves the Neem and Peepal trees "
                    "associated with Sai Baba's daily routine, the Nanda Deep stone pillar, and a quiet meditation path."
                ),
                "latitude": 19.7654,
                "longitude": 74.4756,
                "duration_minutes": 45,
                "opening_hours_notes": "Open daily (~5:30 AM – 9:00 PM; verify locally).",
                "entry_fee_notes": "Free entry.",
                "accessibility_notes": "Level paved garden pathways suitable for elderly visitors.",
                "facilities": ["Shaded Seating", "Garden Paths", "Drinking Water"],
                "photography_rules": "Restricted near shrine lamps; follow Sansthan signage.",
                "website_url": SHIRDI_SOURCE_URL,
            },
            {
                "slug": "khandoba-temple-shirdi",
                "name": "Khandoba Temple (Khandoba Mandir)",
                "category": "heritage",
                "subcategory": "Historic Village Shrine",
                "address_text": "Nagar–Manmad Road, Shirdi, Ahilyanagar, Maharashtra 423109",
                "description": (
                    "The historic village temple of Lord Khandoba where priest Mhalsapati famously "
                    "welcomed the arriving young saint with the words 'Aao Sai' (Welcome, Sai)."
                ),
                "history_significance": (
                    "Situated ~500 m north of Samadhi Mandir, Khandoba Mandir marks the traditional "
                    "entry point of Shri Sai Baba's spiritual mission in Shirdi."
                ),
                "latitude": 19.7695,
                "longitude": 74.4792,
                "duration_minutes": 30,
                "opening_hours_notes": "Open daily (~5:30 AM – 9:30 PM; verify locally).",
                "entry_fee_notes": "Free entry.",
                "accessibility_notes": "Roadside entrance with a few steps at the inner threshold.",
                "facilities": ["Roadside Parking Nearby"],
                "website_url": SHIRDI_WIKI_URL,
            },
            {
                "slug": "dixit-wada-museum-shirdi",
                "name": "Dixit Wada Museum",
                "category": "heritage",
                "subcategory": "Biographical Museum",
                "address_text": "Sansthan Complex, Shirdi, Ahilyanagar, Maharashtra 423109",
                "description": (
                    "Heritage two-story wada built in 1911 by devotee Hari Sitaram (Kakasaheb) Dixit, "
                    "now curated as a museum displaying Sai Baba's personal belongings and archival photos."
                ),
                "history_significance": (
                    "Exhibits include Sai Baba's kafni (robe), leather padukas, chillum, gramophone "
                    "records, cooking utensils, and rare black-and-white photographs from early 20th-century Shirdi."
                ),
                "latitude": 19.7665,
                "longitude": 74.4772,
                "duration_minutes": 45,
                "opening_hours_notes": "Open daily (~9:00 AM – 8:00 PM; verify Sansthan timings locally).",
                "entry_fee_notes": "Free / nominal Sansthan entry (verify at museum gate).",
                "accessibility_notes": "Located inside the Samadhi Mandir complex.",
                "facilities": ["Information Plaques", "Sansthan Complex Amenities"],
                "photography_rules": "Photography prohibited inside the museum.",
                "website_url": SHIRDI_SOURCE_URL,
            },
            {
                "slug": "maruti-mandir-shirdi",
                "name": "Maruti Mandir (Shirdi)",
                "category": "spiritual",
                "subcategory": "Historic Hanuman Shrine",
                "address_text": "Between Chavadi & Dwarkamai, Shirdi, Ahilyanagar, Maharashtra 423109",
                "description": (
                    "A revered village Hanuman shrine standing along the historic lane between "
                    "Dwarkamai and Chavadi, honored during every Thursday evening Palkhi procession."
                ),
                "history_significance": (
                    "During Sai Baba's lifetime, the Thursday night procession paused at Maruti Mandir "
                    "for devotional singing before continuing to Chavadi."
                ),
                "latitude": 19.7667,
                "longitude": 74.4760,
                "duration_minutes": 20,
                "opening_hours_notes": "Open daily (~5:30 AM – 9:30 PM).",
                "entry_fee_notes": "Free entry.",
                "accessibility_notes": "Pedestrian lane access inside the old village core.",
                "facilities": ["Adjacent to Main Sansthan Complex"],
                "website_url": SHIRDI_WIKI_URL,
            },
            {
                "slug": "sai-teerth-devotional-park-shirdi",
                "name": "Sai Teerth Devotional Theme Park",
                "category": "culture",
                "subcategory": "Devotional & Cultural Center",
                "address_text": "Pimpalwadi Road, Shirdi, Ahilyanagar, Maharashtra 423109",
                "description": (
                    "A family-friendly devotional and cultural center ~1 km from Samadhi Mandir featuring "
                    "scale replicas of major Indian temples and audio-visual stories of Shri Sai Baba."
                ),
                "history_significance": (
                    "Designed for visiting families and pilgrims to explore India's sacred temple "
                    "architecture and Sai Baba's life lessons in an indoor climate-controlled setting."
                ),
                "latitude": 19.7631,
                "longitude": 74.4795,
                "duration_minutes": 150,
                "opening_hours_notes": "Hours vary seasonally; confirm current show timings at the official venue counter.",
                "entry_fee_notes": "Ticketed entry; verify current package prices directly at the official ticket desk.",
                "accessibility_notes": "Paved indoor walkways and family seating.",
                "facilities": ["Parking", "Restrooms", "Food Court", "Seating"],
                "website_url": None,
            },
        ],
    },
    {
        "slug": "shani-shingnapur-india",
        "name": "Shani Shingnapur",
        "country_iso": "IND",
        "region_name": "Maharashtra",
        "district_name": "Ahilyanagar",
        "tagline": "Famous open-air Swayambhu Shani shrine & doorless village heritage (~72 km from Shirdi).",
        "summary": (
            "Located in Nevasa taluka of Ahilyanagar district ~72 km southeast of Shirdi, "
            "Shani Shingnapur is renowned for its open-air black-stone Swayambhu idol of Lord Shani "
            "and its traditional village houses built without front door locks."
        ),
        "historical_background": (
            "Centered on a five-foot-high black stone monolith worshiped under the open sky, Shani "
            "Shingnapur is a traditional pilgrimage stop paired by devotees visiting Shirdi."
        ),
        "latitude": 19.4000,
        "longitude": 74.8167,
        "days_min": 1,
        "days_max": 1,
        "best_season": "October – March",
        "budget_usd": 25.0,
        "styles": ["spiritual", "culture"],
        "transit": {
            "flights": [{"mode": "Flight", "hub_name": "Shirdi Airport (SAG) & Chhatrapati Sambhajinagar (IXU)", "hub_code": "SAG / IXU", "summary": "Shirdi Airport is ~85 km northwest; IXU is ~90 km northeast.", "estimated_transfer": "1.5–2h cab drive"}],
            "trains": [{"mode": "Train", "hub_name": "Ahilyanagar (Ahmednagar) & Sainagar Shirdi", "hub_code": "ANG / SNSI", "summary": "Ahmednagar Junction (~35 km) and Sainagar Shirdi (~72 km) connect major rail corridors.", "estimated_transfer": "45 min from Ahmednagar · 1.5h from Shirdi"}],
            "buses": [{"mode": "Bus", "hub_name": "MSRTC Shani Shingnapur Stand", "hub_code": "MSRTC", "summary": "Direct MSRTC buses and shared pilgrimage cabs run daily from Shirdi and Ahilyanagar.", "estimated_transfer": "1.5h road trip from Shirdi"}],
            "local_notes": "Easily visited as a half-day excursion from Shirdi.",
        },
        "attractions": [
            {
                "slug": "shani-dev-temple-shingnapur",
                "name": "Shree Shanidev Temple, Shani Shingnapur",
                "category": "spiritual",
                "subcategory": "Open-Air Shrine",
                "address_text": "Shani Shingnapur, Nevasa, Ahilyanagar, Maharashtra 414105",
                "description": "Open-air marble platform housing the revered Swayambhu black stone idol of Lord Shani.",
                "history_significance": "One of Maharashtra's most visited Shani shrines, famous for doorless village homes.",
                "latitude": 19.4000,
                "longitude": 74.8167,
                "duration_minutes": 90,
                "opening_hours_notes": "Open 24 hours on most days; verify ceremonial timings locally.",
                "entry_fee_notes": "Free general darshan; optional puja offerings at official trust counters.",
                "website_url": "https://en.wikipedia.org/wiki/Shani_Shingnapur",
            },
        ],
    },
    {
        "slug": "nashik-trimbakeshwar-india",
        "name": "Nashik & Trimbakeshwar",
        "country_iso": "IND",
        "region_name": "Maharashtra",
        "district_name": "Nashik",
        "tagline": "Trimbakeshwar Jyotirlinga, Godavari Panchavati ghats, and Sahyadri hills (~87 km from Shirdi).",
        "summary": (
            "On the banks of the sacred Godavari River ~87 km northwest of Shirdi, Nashik and "
            "Trimbakeshwar bring together one of India's twelve Jyotirlingas, the historic Kalaram "
            "and Panchavati temples, and ancient Pandavleni Buddhist caves."
        ),
        "historical_background": (
            "Host to the Kumbh Mela on the Godavari ghats, Nashik is steeped in Ramayana heritage at "
            "Panchavati and houses the 18th-century Peshwa-era Trimbakeshwar Jyotirlinga at the base of Brahmagiri Hill."
        ),
        "latitude": 19.9975,
        "longitude": 73.7898,
        "days_min": 2,
        "days_max": 3,
        "best_season": "October – March",
        "budget_usd": 42.0,
        "styles": ["spiritual", "heritage", "nature"],
        "transit": {
            "flights": [{"mode": "Flight", "hub_name": "Nashik International Airport (Ozar)", "hub_code": "ISK", "summary": "Domestic flights from Delhi, Hyderabad, Bengaluru, Ahmedabad, and Pune.", "estimated_transfer": "30 min cab to Nashik city"}],
            "trains": [{"mode": "Train", "hub_name": "Nashik Road Railway Station", "hub_code": "NK", "summary": "Major Central Railway hub linking Mumbai CSMT, Pune, and New Delhi.", "estimated_transfer": "20 min city bus/auto to Panchavati"}],
            "buses": [{"mode": "Bus", "hub_name": "MSRTC Mahamarg & CBS Nashik", "hub_code": "MSRTC", "summary": "Frequent AC buses to Shirdi (~2h), Mumbai (~3.5h), Pune (~4.5h), and Trimbakeshwar (28 km).", "estimated_transfer": "45 min bus from CBS to Trimbakeshwar"}],
            "local_notes": "Combine Panchavati ghats in the morning with Trimbakeshwar Jyotirlinga in the afternoon.",
        },
        "attractions": [
            {
                "slug": "trimbakeshwar-jyotirlinga-nashik",
                "name": "Trimbakeshwar Shiva Temple (Jyotirlinga)",
                "category": "spiritual",
                "subcategory": "Jyotirlinga",
                "address_text": "Trimbak, Nashik, Maharashtra 422212",
                "description": "18th-century black-basalt Peshwa temple at the source of the Godavari River housing a unique three-faced Jyotirlinga.",
                "history_significance": "One of the twelve sacred Jyotirlingas of India beneath Brahmagiri Hill.",
                "latitude": 19.9322,
                "longitude": 73.5308,
                "duration_minutes": 120,
                "opening_hours_notes": "Daily ~5:30 AM – 9:00 PM (verify VIP/Darshan queue timings locally).",
                "entry_fee_notes": "Free general darshan; optional paid pass at official trust counter.",
                "website_url": "https://en.wikipedia.org/wiki/Trimbakeshwar_Shiva_Temple",
            },
            {
                "slug": "panchavati-ramkund-nashik",
                "name": "Panchavati & Ramkund Ghats",
                "category": "spiritual",
                "subcategory": "Riverfront Ghats",
                "address_text": "Panchavati, Nashik, Maharashtra 422003",
                "description": "Historic Godavari riverfront bathing ghat, Kalaram Mandir, and Sita Gufa shrines.",
                "history_significance": "Traditional Kumbh Mela site along the sacred Godavari River.",
                "latitude": 20.0080,
                "longitude": 73.7921,
                "duration_minutes": 90,
                "opening_hours_notes": "Ghats open daily; temple inner sanctum hours ~6:00 AM – 9:00 PM.",
                "entry_fee_notes": "Free entry.",
                "website_url": "https://en.wikipedia.org/wiki/Nashik",
            },
        ],
    },
]
