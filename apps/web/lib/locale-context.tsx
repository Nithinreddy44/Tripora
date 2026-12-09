"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";
import { formatCurrency } from "@tripora/shared-utils";

export type LocaleCode = "en" | "hi" | "ta" | "te" | "ml" | "kn";

const DICTIONARIES: Record<LocaleCode, Record<string, string>> = {
  en: {
    explore: "Explore",
    planTrip: "Plan Trip",
    assistant: "AI Companion",
    dashboard: "Dashboard",
    signIn: "Sign In",
    heroTitle: "THE WORLD IS YOURS TO EXPLORE.",
  },
  hi: {
    explore: "खोजें",
    planTrip: "यात्रा योजना",
    assistant: "AI साथी",
    dashboard: "डैशबोर्ड",
    signIn: "साइन इन",
    heroTitle: "दुनिया आपकी खोज के लिए है।",
  },
  ta: {
    explore: "ஆராய்க",
    planTrip: "பயண திட்டம்",
    assistant: "AI உதவியாளர்",
    dashboard: "டாஷ்போர்டு",
    signIn: "உள்நுழைக",
    heroTitle: "உலகம் உங்கள் பயணத்திற்கானது.",
  },
  te: {
    explore: "అన్వేషించండి",
    planTrip: "ట్రిప్ ప్లాన్",
    assistant: "AI సహాయకుడు",
    dashboard: "డాష్‌బోర్డ్",
    signIn: "సైన్ ఇన్",
    heroTitle: "ప్రపంచం మీ అన్వేషణ కోసం ఉంది.",
  },
  ml: {
    explore: "പര്യവേക്ഷണം",
    planTrip: "യാത്രാ പദ്ധതി",
    assistant: "AI സഹായി",
    dashboard: "ഡാഷ്‌ബോർഡ്",
    signIn: "സൈൻ ഇൻ",
    heroTitle: "ലോകം നിങ്ങളുടെ യാത്രയ്ക്കുള്ളതാണ്.",
  },
  kn: {
    explore: "ಅನ್ವೇಷಿಸಿ",
    planTrip: "ಪ್ರವಾಸ ಯೋಜನೆ",
    assistant: "AI ಸಹಾಯಕ",
    dashboard: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    signIn: "ಸೈನ್ ಇನ್",
    heroTitle: "ಜಗತ್ತು ನಿಮ್ಮ ಅನ್ವೇಷಣೆಗಾಗಿ ಇದೆ.",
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
    try {
      localStorage.setItem("tripora_locale", loc);
    } catch {
      // ignore storage errors
    }
  };
  const [currency, setCurrency] = useState("USD");
  const [unitSystem, setUnitSystem] = useState<"metric" | "imperial">("metric");
  const [rates, setRates] = useState<Record<string, number>>({ USD: 1 });

  useEffect(() => {
    if (currency === "USD") return;
    api
      .get<{ rates: Record<string, number> }>("/currency/rates?base=USD")
      .then((res) => {
        if (res?.rates) setRates(res.rates);
      })
      .catch(() => {
        // fallback cleanly to USD=1 if offline
      });
  }, [currency]);

  const t = (key: string) => DICTIONARIES[locale]?.[key] ?? DICTIONARIES.en[key] ?? key;

  const formatMoney = (usdAmount: number | null | undefined) => {
    const rate = rates[currency] ?? 1;
    const effectiveCurrency = rates[currency] ? currency : "USD";
    return formatCurrency(usdAmount, effectiveCurrency, "en-US", rate);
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
