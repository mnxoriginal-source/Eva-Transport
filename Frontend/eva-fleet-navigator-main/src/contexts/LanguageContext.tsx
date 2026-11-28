import React, { createContext, useContext, useState, ReactNode, useCallback } from "react";
import { translations } from "@/i18n/translations";

export type Language = "en" | "ar";

export type TranslationKey = keyof typeof translations;

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey) => string;
  dir: "ltr";
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem("eva-lang");
    return (saved === "ar" ? "ar" : "en") as Language;
  });

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem("eva-lang", lang);
    // Always LTR - Arabic does NOT change layout direction
    document.documentElement.dir = "ltr";
    document.documentElement.lang = lang;
  }, []);

  // Set initial lang attribute (always LTR)
  React.useEffect(() => {
    document.documentElement.dir = "ltr";
    document.documentElement.lang = language;
  }, [language]);

  const t = useCallback((key: TranslationKey): string => {
    const entry = translations[key];
    return entry?.[language] ?? key;
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, dir: "ltr" }}>
      {children}
    </LanguageContext.Provider>
  );
};

const defaultContext: LanguageContextType = {
  language: "en",
  setLanguage: () => {},
  t: (key: TranslationKey) => translations[key]?.en ?? key,
  dir: "ltr" as const,
};

export const useLanguage = () => {
  const ctx = useContext(LanguageContext);
  return ctx ?? defaultContext;
};
