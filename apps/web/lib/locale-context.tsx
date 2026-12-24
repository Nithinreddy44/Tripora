"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";
import { formatCurrency } from "@tripora/shared-utils";

export type LocaleCode = "en" | "hi" | "ta" | "te" | "ml" | "kn";

const DICTIONARIES: Record<LocaleCode, Record<string, string>> = {
  en: {
    explore: "Explore",
    india: "India",
    international: "International",
    travelHub: "Travel Hub",
    planTrip: "Plan a Trip",
    assistant: "AI Assistant",
    about: "About",
    community: "Community",
    bookings: "Bookings",
    dashboard: "Dashboard",
    signIn: "Sign In",
    getStarted: "Get Started",
    signOut: "Sign out",
    heroEyebrow: "Tripora Travel Atlas",
    heroTitlePrefix: "THE WORLD IS YOURS TO",
    heroTitleAccent: "EXPLORE.",
    heroSubtitle:
      "Discover extraordinary destinations, explore hidden experiences, and create journeys that are uniquely yours.",
    planMyTrip: "Plan My Trip",
    trendingDestinations: "Trending Destinations",
    exploreByStyle: "Explore By Travel Style",
    recommended: "Recommended",
    bestSeason: "Best season",
    estDailyBudget: "Est. daily budget",
  },
  hi: {
    explore: "खोजें",
    india: "भारत",
    travelHub: "यात्रा हब",
    planTrip: "यात्रा योजना",
    assistant: "AI सहायक",
    community: "समुदाय",
    bookings: "बुकिंग",
    dashboard: "डैशबोर्ड",
    signIn: "लॉगिन",
    getStarted: "शुरू करें",
    signOut: "साइन आउट",
    heroEyebrow: "ट्रिपोरा ट्रैवल एटलस",
    heroTitlePrefix: "दुनिया आपकी खोज के लिए",
    heroTitleAccent: "तैयार है।",
    heroSubtitle:
      "असाधारण गंतव्यों की खोज करें, छिपे हुए अनुभव देखें, और अपनी अनूठी यात्रा बनाएं।",
    planMyTrip: "मेरी यात्रा प्लान करें",
    trendingDestinations: "लोकप्रिय गंतव्य",
    exploreByStyle: "यात्रा शैली के अनुसार खोजें",
    recommended: "अनुशंसित",
    bestSeason: "सर्वोत्तम मौसम",
    estDailyBudget: "अनुमानित दैनिक बजट",
  },
  ta: {
    explore: "ஆராய்க",
    india: "இந்தியா",
    travelHub: "பயண மையம்",
    planTrip: "பயண திட்டம்",
    assistant: "AI உதவியாளர்",
    community: "சமூகம்",
    bookings: "முன்பதிவுகள்",
    dashboard: "டாஷ்போர்டு",
    signIn: "உள்நுழைக",
    getStarted: "தொடங்குங்கள்",
    signOut: "வெளியேறு",
    heroEyebrow: "டிரிபோரா பயண அட்லஸ்",
    heroTitlePrefix: "உலகம் உங்கள் பயணத்திற்காக",
    heroTitleAccent: "காத்திருக்கிறது.",
    heroSubtitle:
      "சிறந்த இடங்களை கண்டறியுங்கள், மறைந்திருக்கும் அனுபவங்களை ஆராயுங்கள், உங்கள் பயணத்தை உருவாக்குங்கள்.",
    planMyTrip: "என் பயணத்தைத் திட்டமிடு",
    trendingDestinations: "பிரபலமான இடங்கள்",
    exploreByStyle: "பயண பாணி வாரியாக ஆராய்க",
    recommended: "பரிந்துரைக்கப்பட்டது",
    bestSeason: "சிறந்த பருவம்",
    estDailyBudget: "மதிப்பீட்டு தினசரி பட்ஜெட்",
  },
  te: {
    explore: "అన్వేషించండి",
    india: "భారత్",
    travelHub: "ప్రయాణ హబ్",
    planTrip: "ట్రిప్ ప్లాన్",
    assistant: "AI సహాయకుడు",
    community: "కమ్యూనిటీ",
    bookings: "బుకింగ్స్",
    dashboard: "డాష్‌బోర్డ్",
    signIn: "లాగిన్",
    getStarted: "ప్రారంభించండి",
    signOut: "సైన్ అవుట్",
    heroEyebrow: "ట్రిపోరా ట్రావెల్ అట్లాస్",
    heroTitlePrefix: "ప్రపంచం మీ అన్వేషణ కోసం",
    heroTitleAccent: "సిద్ధంగా ఉంది.",
    heroSubtitle:
      "అద్భుతమైన గమ్యస్థానాలను కనుగొనండి, దాగి ఉన్న అనుభవాలను చూడండి, మీ ప్రత్యేక యాత్రను రూపొందించండి.",
    planMyTrip: "నా ట్రిప్ ప్లాన్ చేయి",
    trendingDestinations: "ట్రెండింగ్ గమ్యస్థానాలు",
    exploreByStyle: "ప్రయాణ శైలి ప్రకారం అన్వేషించండి",
    recommended: "సిఫార్సు చేయబడింది",
    bestSeason: "ఉత్తమ సీజన్",
    estDailyBudget: "అంచనా రోజువారీ బడ్జెట్",
  },
  ml: {
    explore: "പര്യവേക്ഷണം",
    india: "ഇന്ത്യ",
    travelHub: "യാത്രാ ഹബ്",
    planTrip: "യാത്രാ പദ്ധതി",
    assistant: "AI സഹായി",
    community: "കമ്മ്യൂണിറ്റി",
    bookings: "ബുക്കിംഗുകൾ",
    dashboard: "ഡാഷ്‌ബോർഡ്",
    signIn: "ലോഗിൻ",
    getStarted: "ആരംഭിക്കുക",
    signOut: "സൈൻ ഔട്ട്",
    heroEyebrow: "ട്രിപ്പോറ ട്രാവൽ അറ്റ്ലസ്",
    heroTitlePrefix: "ലോകം നിങ്ങളുടെ യാത്രയ്ക്കായി",
    heroTitleAccent: "തുറന്നിരിക്കുന്നു.",
    heroSubtitle:
      "അസാധാരണമായ സ്ഥലങ്ങൾ കണ്ടെത്തുക, മറഞ്ഞിരിക്കുന്ന അനുഭവങ്ങൾ ആസ്വദിക്കുക, നിങ്ങളുടെ യാത്ര ആസൂത്രണം ചെയ്യുക.",
    planMyTrip: "എന്റെ യാത്ര പ്ലാൻ ചെയ്യുക",
    trendingDestinations: "പ്രചാരത്തിലുള്ള സ്ഥലങ്ങൾ",
    exploreByStyle: "യാത്രാ രീതി അനുസരിച്ച് തിരയുക",
    recommended: "ശുപാർശ ചെയ്തത്",
    bestSeason: "മികച്ച സീസൺ",
    estDailyBudget: "കണക്കാക്കിയ ദിവസ ബജറ്റ്",
  },
  kn: {
    explore: "ಅನ್ವೇಷಿಸಿ",
    india: "ಭಾರತ",
    travelHub: "ಪ್ರಯಾಣ ಹಬ್",
    planTrip: "ಪ್ರವಾಸ ಯೋಜನೆ",
    assistant: "AI ಸಹಾಯಕ",
    community: "ಸಮುದಾಯ",
    bookings: "ಬುಕಿಂಗ್‌ಗಳು",
    dashboard: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    signIn: "ಲಾಗಿನ್",
    getStarted: "ಪ್ರಾರಂಭಿಸಿ",
    signOut: "ಸೈನ್ ಔಟ್",
    heroEyebrow: "ಟ್ರಿಪೋರಾ ಟ್ರಾವೆಲ್ ಅಟ್ಲಾಸ್",
    heroTitlePrefix: "ಜಗತ್ತು ನಿಮ್ಮ ಅನ್ವೇಷಣೆಗಾಗಿ",
    heroTitleAccent: "ತೆರೆದಿದೆ.",
    heroSubtitle:
      "ಅದ್ಭುತ ತಾಣಗಳನ್ನು ಅನ್ವೇಷಿಸಿ, ಗುಪ್ತ ಅನುಭವಗಳನ್ನು ಹುಡುಕಿ, ನಿಮ್ಮದೇ ಆದ ಪ್ರವಾಸವನ್ನು ರೂಪಿಸಿ.",
    planMyTrip: "ನನ್ನ ಪ್ರವಾಸ ಯೋಜಿಸಿ",
    trendingDestinations: "ಜನಪ್ರಿಯ ತಾಣಗಳು",
    exploreByStyle: "ಪ್ರಯಾಣ ಶೈಲಿಯ ಪ್ರಕಾರ ಹುಡುಕಿ",
    recommended: "ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ",
    bestSeason: "ಉತ್ತಮ ಋತು",
    estDailyBudget: "ಅಂದಾಜು ದೈನಂದಿನ ಬಜೆಟ್",
  },
};

interface LocaleContextValue {
  locale: LocaleCode;
  currency: string;
  unitSystem: "metric" | "imperial";
  rates: Record<string, number>;
  setLocale: (loc: LocaleCode) => void;
  setCurrency: (cur: string) => void;
  setUnitSystem: (u: "metric" | "imperial") => void;
  t: (key: string) => string;
  formatMoney: (usdAmount: number | null | undefined) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>("en");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("tripora_locale") as LocaleCode | null;
      if (saved && saved in DICTIONARIES) {
        setLocaleState(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const setLocale = (loc: LocaleCode) => {
    setLocaleState(loc);
    if (typeof document !== "undefined") {
      document.documentElement.lang = loc;
    }
    try {
      localStorage.setItem("tripora_locale", loc);
    } catch {
      // ignore storage errors
    }
  };
  const [currency, setCurrencyState] = useState("INR");
  const [unitSystem, setUnitSystem] = useState<"metric" | "imperial">("metric");
  const [rates, setRates] = useState<Record<string, number>>({ USD: 1, INR: 84 });

  useEffect(() => {
    try {
      const savedCurrency = localStorage.getItem("tripora_currency");
      if (savedCurrency) setCurrencyState(savedCurrency);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setCurrency = (next: string) => {
    setCurrencyState(next);
    try {
      localStorage.setItem("tripora_currency", next);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (currency === "USD") return;
    api
      .get<{ rates: Record<string, number> }>("/currency/rates?base=USD")
      .then((res) => {
        if (res?.rates) setRates(res.rates);
      })
      .catch(() => {
        // fallback cleanly to initial rates if offline
      });
  }, [currency]);

  const t = (key: string) => DICTIONARIES[locale]?.[key] ?? DICTIONARIES.en[key] ?? key;

  const formatMoney = (usdAmount: number | null | undefined) => {
    const rate = rates[currency] ?? 1;
    const effectiveCurrency = rates[currency] ? currency : "USD";
    return formatCurrency(
      usdAmount,
      effectiveCurrency,
      effectiveCurrency === "INR" ? "en-IN" : "en-US",
      rate
    );
  };

  return (
    <LocaleContext.Provider
      value={{
        locale,
        currency,
        unitSystem,
        rates,
        setLocale,
        setCurrency,
        setUnitSystem,
        t,
        formatMoney,
      }}
    >
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used inside LocaleProvider");
  return ctx;
}
