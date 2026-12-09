"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";
import { formatCurrency } from "@tripora/shared-utils";

type LocaleCode = "en" | "hi" | "ta";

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
  const [locale, setLocale] = useState<LocaleCode>("en");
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
